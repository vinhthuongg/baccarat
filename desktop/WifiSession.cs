using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

internal static partial class BaccaratTool {
    static readonly object WifiLock = new object();
    static WifiSession currentWifi;

    static void StopWifi() {
        lock (WifiLock) {
            if (currentWifi != null) currentWifi.Stop();
            currentWifi = null;
        }
    }

    // Only the loopback listener routes to this handler. A cross-origin form
    // cannot supply the per-publisher header and never gets a CORS grant.
    static void WifiControl(string path, Dictionary<string,string> fields, NetworkStream stream,
                            byte[] header, int end, int size) {
        string origin, owner, length;
        int bytes;
        int maxBytes = path == "/wifi/frame" ? 1024*1024 :
            (path == "/wifi/profile" || path.StartsWith("/wifi/reply/",StringComparison.Ordinal)) ? 2048 : 0;
        Guid key;
        if (!fields.TryGetValue("Origin",out origin) || origin != Origin ||
            !fields.TryGetValue("X-Baccarat-Publisher",out owner) || !Guid.TryParseExact(owner,"D",out key) ||
            fields.ContainsKey("Transfer-Encoding") || !fields.TryGetValue("Content-Length",out length) ||
            !Int32.TryParse(length,NumberStyles.None,CultureInfo.InvariantCulture,out bytes) ||
            bytes < size-end || bytes > maxBytes) {
            Respond(stream,"403 Forbidden","text/plain",null);
            return;
        }
        var packet = new byte[bytes];
        Buffer.BlockCopy(header,end,packet,0,size-end);
        for (int i=size-end; i<bytes;) {
            int count = stream.Read(packet,i,bytes-i);
            if (count == 0) return;
            i += count;
        }
        // A long poll must never hold the stream's lifecycle lock.
        if (path == "/wifi/next") {
            WifiSession current;
            lock (WifiLock) {
                current = currentWifi;
                if (current != null && current.Owner == key) current.Touch();
            }
            if (current == null || current.Owner != key) Respond(stream,"409 Conflict","text/plain",null);
            else Respond(stream,"200 OK","text/plain; charset=utf-8",current.NextRequest());
            return;
        }
        string status = "200 OK", reply = "";
        lock (WifiLock) {
            var active = currentWifi;
            if (path == "/wifi/start") {
                if (active != null && active.Owner != key) StopWifi();
                try {
                    if (currentWifi == null) currentWifi = new WifiSession(key);
                    reply = "http://" + currentWifi.HostName + currentWifi.Prefix;
                } catch (Exception e) {
                    status = "503 Service Unavailable";
                    reply = e is InvalidOperationException ? "Không tìm thấy mạng Wi-Fi hoặc Ethernet nội bộ." :
                        "Không thể chia sẻ qua Wi-Fi. Hãy kiểm tra kết nối và quyền truy cập mạng của Baccarat.";
                }
            } else if (active == null || active.Owner != key) {
                status = "409 Conflict";
            } else if (path == "/wifi/stop") {
                StopWifi();
            } else if (path == "/wifi/profile" && bytes > 0 && bytes <= 2048) {
                active.Touch();
                active.Profile = packet;
            } else if (path.StartsWith("/wifi/reply/",StringComparison.Ordinal) && bytes <= 2048) {
                active.Touch();
                active.Answer(path.Substring("/wifi/reply/".Length),packet);
            } else if (path == "/wifi/ping" || (path == "/wifi/frame" && bytes > 0)) {
                active.Publish(packet);
                reply = active.Viewers.ToString(CultureInfo.InvariantCulture);
            } else status = "400 Bad Request";
        }
        Respond(stream,status,"text/plain; charset=utf-8",Encoding.UTF8.GetBytes(reply));
    }

    sealed class WifiSession {
        public readonly Guid Owner;
        public readonly string Prefix, HostName;
        public readonly TcpListener Listener;
        public readonly SemaphoreSlim Slots = new SemaphoreSlim(48);
        public volatile bool Running = true;
        public int Viewers;
        readonly byte[] local, mask;
        readonly Stopwatch lease = Stopwatch.StartNew();
        readonly Stopwatch frameAge = new Stopwatch();
        // Background browsers can defer timers for a minute. Only the
        // authenticated publisher can keep its session alive, never a viewer.
        const int PublisherTimeout = 90000;
        public void Touch() { lease.Restart(); }
        readonly Timer expiry;
        readonly object gate = new object();
        public volatile byte[] Profile = Encoding.UTF8.GetBytes("null");
        sealed class Request {
            public readonly string Id = Guid.NewGuid().ToString("N");
            public byte[] Data, Reply;
            public bool Taken;
        }
        readonly List<Request> requests = new List<Request>();

        // Only the loopback publisher can read requests or publish a balance.
        // A guest can submit one bounded operation and read its own reply.
        public void WalletRequest(Dictionary<string,string> fields, NetworkStream stream, byte[] header, int end, int size) {
            string origin, type, length;
            int bytes;
            if (!fields.TryGetValue("Origin",out origin) || origin != "http://" + HostName ||
                !fields.TryGetValue("X-Baccarat-Wallet",out type) || type != "1" ||
                fields.ContainsKey("Transfer-Encoding") || !fields.TryGetValue("Content-Length",out length) ||
                !Int32.TryParse(length,NumberStyles.None,CultureInfo.InvariantCulture,out bytes) ||
                bytes <= 0 || bytes > 4096 || bytes < size-end) {
                Respond(stream,"403 Forbidden","text/plain",null);
                return;
            }
            var item = new Request {Data=new byte[bytes]};
            Buffer.BlockCopy(header,end,item.Data,0,size-end);
            for (int i=size-end; i<bytes;) {
                int n = stream.Read(item.Data,i,bytes-i);
                if (n <= 0) return;
                i += n;
            }
            lock (requests) {
                if (Running && requests.Count < 16) {
                    requests.Add(item);
                    Monitor.PulseAll(requests);
                    var timer = Stopwatch.StartNew();
                    while (Running && item.Reply == null && timer.ElapsedMilliseconds < 6500)
                        Monitor.Wait(requests,Math.Max(1,6500-(int)timer.ElapsedMilliseconds));
                    requests.Remove(item);
                }
            }
            Respond(stream,item.Reply == null ? "503 Service Unavailable" : "200 OK","application/json; charset=utf-8",item.Reply);
        }

        public byte[] NextRequest() {
            lock (requests) {
                var item = requests.Find(r => !r.Taken);
                if (item == null && Running) {
                    Monitor.Wait(requests,2200);
                    item = requests.Find(r => !r.Taken);
                }
                if (item == null || !Running) return null;
                item.Taken = true;
                var prefix = Encoding.ASCII.GetBytes(item.Id + "\n");
                var data = new byte[prefix.Length + item.Data.Length];
                Buffer.BlockCopy(prefix,0,data,0,prefix.Length);
                Buffer.BlockCopy(item.Data,0,data,prefix.Length,item.Data.Length);
                return data;
            }
        }

        public void Answer(string id, byte[] data) {
            lock (requests) {
                var item = requests.Find(r => r.Id == id);
                if (item != null) item.Reply = data;
                Monitor.PulseAll(requests);
            }
        }
        byte[] latest;
        long version;

        static bool Private(byte[] ip) {
            return ip.Length == 4 && (ip[0] == 10 || ip[0] == 192 && ip[1] == 168 ||
                ip[0] == 172 && ip[1] >= 16 && ip[1] <= 31);
        }

        static UnicastIPAddressInformation FindNetwork() {
            UnicastIPAddressInformation best = null;
            int score = -1;
            foreach (var adapter in NetworkInterface.GetAllNetworkInterfaces()) {
                bool wireless = adapter.NetworkInterfaceType == NetworkInterfaceType.Wireless80211;
                if (adapter.OperationalStatus != OperationalStatus.Up ||
                    !(wireless || adapter.NetworkInterfaceType == NetworkInterfaceType.Ethernet ||
                      adapter.NetworkInterfaceType == NetworkInterfaceType.GigabitEthernet)) continue;
                var properties = adapter.GetIPProperties();
                int priority = wireless ? 1 : 0;
                foreach (var gw in properties.GatewayAddresses) {
                    if (gw.Address.AddressFamily == AddressFamily.InterNetwork && !gw.Address.Equals(IPAddress.Any)) {
                        priority += 2;
                        break;
                    }
                }
                foreach (var ip in properties.UnicastAddresses) {
                    if (priority <= score || !Private(ip.Address.GetAddressBytes()) || ip.IPv4Mask == null ||
                        ip.IPv4Mask.Equals(IPAddress.Any) || ip.IPv4Mask.Equals(IPAddress.Broadcast)) continue;
                    best = ip;
                    score = priority;
                }
            }
            if (best == null) throw new InvalidOperationException();
            return best;
        }

        public WifiSession(Guid owner) {
            Owner = owner;
            var net = FindNetwork();
            local = net.Address.GetAddressBytes();
            mask = net.IPv4Mask.GetAddressBytes();
            byte[] secret = new byte[16];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(secret);
            Prefix = "/" + BitConverter.ToString(secret).Replace("-","").ToLowerInvariant() + "/";
            try { Listener = StartListener(net.Address,8178); }
            catch (SocketException) { Listener = StartListener(net.Address,0); }
            HostName = Listener.LocalEndpoint.ToString();
            expiry = new Timer(delegate {
                lock (WifiLock) {
                    if (currentWifi == this && lease.ElapsedMilliseconds > PublisherTimeout) StopWifi();
                }
            },null,2000,2000);
            new Thread(() => Accept(this)) {IsBackground=true}.Start();
        }

        public bool Allows(TcpClient client) {
            var peer = client.Client.RemoteEndPoint as IPEndPoint;
            if (peer == null) return false;
            byte[] ip = peer.Address.GetAddressBytes();
            if (!Private(ip)) return false;
            for (int i=0; i<4; i++) if ((ip[i] & mask[i]) != (local[i] & mask[i])) return false;
            return true;
        }

        public string GuestFile(string path) {
            if (!Running || !path.StartsWith(Prefix,StringComparison.Ordinal)) return "";
            string name = path.Substring(Prefix.Length);
            if (name == "") return "/desktop/wifi-view.html";
            if (name == "mobile") return "/desktop/wifi-mobile.html";
            if (name == "wifi-view.js") return "/desktop/wifi-view.js";
            if (name == "session-status.js") return "/session-status.js";
            if (name == "wifi-account.js") return "/desktop/wifi-account.js";
            if (name == "wagers.js" || name == "settlement.js") return "/web/shared/" + name;
            if (name.StartsWith("styles/",StringComparison.Ordinal) ||
                name.StartsWith("src/",StringComparison.Ordinal) ||
                name.StartsWith("media/",StringComparison.Ordinal)) return "/mobile/" + name;
            return "";
        }

        public void Stop() {
            Running = false;
            expiry.Dispose();
            Listener.Stop();
            lock (requests) Monitor.PulseAll(requests);
            lock (gate) { latest = null; Monitor.PulseAll(gate); }
        }

        public void Publish(byte[] packet) {
            Touch();
            if (packet.Length == 0) return;
            lock (gate) {
                latest = packet;
                frameAge.Restart();
                version++;
                Monitor.PulseAll(gate);
            }
        }

        // One encoded frame serves every viewer. A slow reader skips to the
        // latest frame instead of accumulating video in a per-device queue.
        public void Watch(NetworkStream stream) {
            if (Interlocked.Increment(ref Viewers) > 16) {
                Interlocked.Decrement(ref Viewers);
                Respond(stream,"503 Service Unavailable","text/plain",null);
                return;
            }
            try {
                byte[] headers = Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n");
                stream.Write(headers,0,headers.Length);
                // Start with the next frame. A cached countdown would give a
                // rejoining phone extra time to bet on a closed round.
                long seen;
                lock (gate) seen = version;
                while (Running) {
                    byte[] data;
                    lock (gate) {
                        if (Running && seen == version) Monitor.Wait(gate,1000);
                        if (!Running) break;
                        data = seen == version || frameAge.ElapsedMilliseconds > 2500 ? null : latest;
                        seen = version;
                    }
                    byte[] size = BitConverter.GetBytes(IPAddress.HostToNetworkOrder(data == null ? 0 : data.Length));
                    stream.Write(size,0,4);
                    if (data != null) stream.Write(data,0,data.Length);
                }
            } finally { Interlocked.Decrement(ref Viewers); }
        }
    }
}
