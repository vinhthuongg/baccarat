using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Baccarat")]
[assembly: AssemblyDescription("Bảng điều khiển Baccarat")]
[assembly: AssemblyVersion("1.1.30.0")]

internal static partial class BaccaratTool {
    // Both loopback ports are already allowed by the desktop extension.
    static int Port = 8176;
    static string Host { get { return "127.0.0.1:" + Port.ToString(CultureInfo.InvariantCulture); } }
    static string Origin { get { return "http://" + Host; } }
    const string Title = "Baccarat";
    static readonly Dictionary<string, byte[]> Files = new Dictionary<string, byte[]>(StringComparer.Ordinal);
    static readonly Dictionary<string, string> Types = new Dictionary<string, string> {
        {".html","text/html; charset=utf-8"}, {".css","text/css; charset=utf-8"}, {".js","text/javascript; charset=utf-8"},
        {".png","image/png"}, {".jpg","image/jpeg"}, {".svg","image/svg+xml"},
        {".webp","image/webp"}, {".avif","image/avif"}, {".gif","image/gif"},
        {".woff2","font/woff2"}, {".zip","application/zip"}, {"","text/plain; charset=utf-8"}
    };
    static readonly SemaphoreSlim Slots = new SemaphoreSlim(32);
    static TcpListener listener;
    static volatile bool closing;
    static BaccaratLicense license;

    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool SetHandleInformation(IntPtr handle, uint mask, uint flags);

    // Keep the listener owned only by Baccarat even when Chrome starts a new process.
    static TcpListener StartListener(IPAddress address, int port) {
        var socket = new TcpListener(address,port) { ExclusiveAddressUse=true };
        try {
            const uint HandleFlagInherit = 1;
            if (!SetHandleInformation(socket.Server.Handle,HandleFlagInherit,0))
                throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
            socket.Start();
            return socket;
        } catch { socket.Stop(); throw; }
    }

    static void LoadSite() {
        using (Stream resource = Assembly.GetExecutingAssembly().GetManifestResourceStream("site.zip"))
        using (var zip = new ZipArchive(resource, ZipArchiveMode.Read)) {
            foreach (var entry in zip.Entries) {
                if (entry.Name.Length == 0) continue;
                using (var input = entry.Open())
                using (var buffer = new MemoryStream()) {
                    input.CopyTo(buffer);
                    string path = "/" + entry.FullName.Replace('\\','/');
                    byte[] data = buffer.ToArray();
                    if (path == "/tool.html" || path == "/index.html" || path == "/mobile/index.html" ||
                        path == "/desktop/wifi-view.html" || path == "/desktop/wifi-mobile.html") {
                        string html = Encoding.UTF8.GetString(data);
                        data = Encoding.UTF8.GetBytes(html.Replace("</head>","<script defer src=\"license-status.js\"></script></head>"));
                    }
                    Files.Add(path, data);
                }
            }
        }
    }

    // Serve only build-time resources. Request paths are never used as filesystem paths.
    static void Serve(TcpClient client, WifiSession wifi = null) {
        using (client) {
            client.ReceiveTimeout = client.SendTimeout = 5000;
            using (var stream = client.GetStream()) {
                var header = new byte[8192];
                int size = 0, end = -1;
                while (size < header.Length && end < 0) {
                    int n = stream.Read(header, size, header.Length - size);
                    if (n == 0) return;
                    int first = Math.Max(3, size);
                    size += n;
                    for (int i = first; i < size; i++) {
                        if (header[i-3] == 13 && header[i-2] == 10 && header[i-1] == 13 && header[i] == 10) { end = i+1; break; }
                    }
                }
                if (end < 0) return;
                if (!license.Valid || closing) {
                    Respond(stream,"403 Forbidden","text/plain",null);
                    return;
                }
                string[] lines = Encoding.ASCII.GetString(header,0,end).Split(new[]{"\r\n"},StringSplitOptions.None);
                string[] request = lines[0].Split(' ');
                var fields = new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
                foreach (string line in lines) {
                    int colon = line.IndexOf(':');
                    if (colon <= 0) continue;
                    string key = line.Substring(0,colon);
                    if (fields.ContainsKey(key)) return;
                    fields.Add(key,line.Substring(colon+1).Trim());
                }
                string host;
                fields.TryGetValue("Host",out host);
                byte[] body = null;
                string status = "400 Bad Request", mime = "text/plain";
                if (request.Length == 3 && host == (wifi == null ? Host : wifi.HostName)) {
                    string path = request[1].Split('?')[0];
                    if (wifi != null) {
                        if (path == wifi.Prefix + "profile" && request[0] == "GET") {
                            Respond(stream,"200 OK","application/json; charset=utf-8",wifi.Profile);
                            return;
                        }
                        if (path == wifi.Prefix + "wallet" && request[0] == "POST") {
                            wifi.WalletRequest(fields,stream,header,end,size);
                            return;
                        }
                        if (path == wifi.Prefix + "watch" && request[0] == "GET") {
                            wifi.Watch(stream);
                            return;
                        }
                        path = wifi.GuestFile(path);
                    } else {
                        if (path.StartsWith("/wifi/",StringComparison.Ordinal) && request[0] == "POST") {
                            WifiControl(path,fields,stream,header,end,size);
                            return;
                        }
                        if (path == "/") path = "/tool.html";
                        if (path == "/mobile/") path = "/mobile/index.html";
                        if (path == "/mobile/license-status.js") path = "/license-status.js";
                    }
                    if (request[0] != "GET" && request[0] != "HEAD") status = "405 Method Not Allowed";
                    else if (!Files.TryGetValue(path,out body)) status = "404 Not Found";
                    else {
                        status = "200 OK";
                        if (!Types.TryGetValue(Path.GetExtension(path),out mime)) mime = "application/octet-stream";
                    }
                }
                Respond(stream,status,mime,body,request[0] == "HEAD");
            }
        }
    }

    static void Respond(NetworkStream stream,string status,string mime,byte[] body,bool head = false) {
        int length = body == null ? 0 : body.Length;
        string headers = "HTTP/1.1 " + status + "\r\nContent-Type: " + mime + "\r\nContent-Length: " +
            length.ToString(CultureInfo.InvariantCulture) + "\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: SAMEORIGIN\r\nConnection: close\r\n\r\n";
        byte[] bytes = Encoding.ASCII.GetBytes(headers);
        stream.Write(bytes,0,bytes.Length);
        if (body != null && !head) stream.Write(body,0,length);
    }

    static void Accept(WifiSession wifi = null) {
        var socket = wifi == null ? listener : wifi.Listener;
        var slots = wifi == null ? Slots : wifi.Slots;
        while (!closing && (wifi == null || wifi.Running)) {
            TcpClient client;
            try { client = socket.AcceptTcpClient(); }
            catch (SocketException) { if (wifi != null || closing) break; throw; }
            catch (ObjectDisposedException) { if (wifi != null || closing) break; throw; }
            catch (InvalidOperationException) { if (wifi != null) break; throw; }
            if ((wifi != null && !wifi.Allows(client)) || !slots.Wait(0)) { client.Close(); continue; }
            ThreadPool.QueueUserWorkItem(delegate {
                try { Serve(client,wifi); }
                catch (IOException) { /* Browser closed its connection. */ }
                catch (SocketException) { /* Client no longer available. */ }
                catch (ObjectDisposedException) { /* Viewer left while streaming. */ }
                finally { slots.Release(); }
            });
        }
    }

    static string BrowserPath(string browser) {
        string relative = browser == "edge" ? @"Microsoft\Edge\Application\msedge.exe" : @"Google\Chrome\Application\chrome.exe";
        foreach (string variable in new[]{"ProgramW6432","ProgramFiles","ProgramFiles(x86)","LOCALAPPDATA"}) {
            string root = Environment.GetEnvironmentVariable(variable);
            if (String.IsNullOrEmpty(root)) continue;
            string file = Path.Combine(root,relative);
            if (File.Exists(file)) return file;
        }
        return null;
    }

    static void Launch(string browser) {
        if (closing || !license.Valid) return;
        if (browser == null) {
            string id = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice","ProgId","") as string;
            browser = (id ?? "").StartsWith("MSEdge",StringComparison.OrdinalIgnoreCase) ? "edge" : "chrome";
            if (BrowserPath(browser) == null) browser = browser == "edge" ? "chrome" : "edge";
        }
        string binary = BrowserPath(browser);
        if (binary == null) {
            MessageBox.Show("Mở Chrome hoặc Edge và truy cập " + Origin + "/tool.html",Title);
            return;
        }
        Process.Start(new ProcessStartInfo(binary,"--app=" + Origin + "/tool.html") {UseShellExecute=true});
    }

    [STAThread]
    static int Main(string[] args) {
        bool serverOnly = Array.IndexOf(args,"--serve") >= 0;
        if (serverOnly && Array.IndexOf(args,"--test-port") >= 0) Port = 18176;
        bool openWindow = !serverOnly && Array.IndexOf(args,"--tray") < 0;
        string browser = Array.IndexOf(args,"--edge") >= 0 ? "edge" : Array.IndexOf(args,"--chrome") >= 0 ? "chrome" : null;
        try {
            Application.EnableVisualStyles();
            license = new BaccaratLicense();
            if (!license.Verify()) {
                if (!openWindow) return 2;
                using (var activation = new ActivationForm(license)) {
                    if (activation.ShowDialog() != DialogResult.OK || !license.Valid) return 2;
                }
            }
            using (var instance = new Mutex(false,@"Local\BaccaratTool.Port" + Port))
            using (var alternate = new EventWaitHandle(false,EventResetMode.ManualReset,@"Local\BaccaratTool.Alternate" + Port)) {
                bool owned;
                try { owned = instance.WaitOne(0); } catch (AbandonedMutexException) { owned = true; }
                if (!owned) {
                    if (alternate.WaitOne(0)) Port = 8177;
                    if (openWindow) Launch(browser);
                    return 0;
                }
                alternate.Reset();
                LoadSite();
                try { listener = StartListener(IPAddress.Loopback,Port); }
                catch (SocketException error) {
                    if (Port != 8176 || (error.SocketErrorCode != SocketError.AddressAlreadyInUse &&
                        error.SocketErrorCode != SocketError.AccessDenied)) throw;
                    listener = StartListener(IPAddress.Loopback,8177);
                    Port = 8177;
                    alternate.Set();
                }
                using (var refresh = new System.Threading.Timer(license.Refresh,null,300000,300000))
                try {
                    var thread = new Thread(() => Accept()) {IsBackground=true};
                    thread.Start();
                    if (serverOnly) {
                        while (license.Valid && thread.IsAlive) Thread.Sleep(250);
                        return 2;
                    }
                    using (var expiry = new System.Windows.Forms.Timer { Interval=500 })
                    using (var menu = new ContextMenuStrip())
                    using (var tray = new NotifyIcon()) {
                        expiry.Tick += delegate { if (!license.Valid) Application.ExitThread(); };
                        expiry.Start();
                        menu.Items.Add("Mở trong Chrome",null,delegate { Launch("chrome"); });
                        menu.Items.Add("Mở trong Edge",null,delegate { Launch("edge"); });
                        menu.Items.Add("Thoát công cụ",null,delegate { Application.ExitThread(); });
                        tray.Icon = SystemIcons.Application;
                        tray.Text = Title + " · " + Host;
                        tray.ContextMenuStrip = menu;
                        tray.DoubleClick += delegate { Launch(browser); };
                        tray.Visible = true;
                        if (openWindow) Launch(browser);
                        Application.Run();
                    }
                } finally { closing = true; StopWifi(); listener.Stop(); }
                if (!license.Valid) {
                    if (openWindow) MessageBox.Show(license.Reason,Title,MessageBoxButtons.OK,MessageBoxIcon.Information);
                    return 2;
                }
            }
            return 0;
        } catch (Exception error) {
            if (openWindow) MessageBox.Show("Không thể mở bảng điều khiển Baccarat. " + error.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
