using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

// Only the public RSA modulus and authority URL are embedded in this program.
// License data never goes through the UI's HTTP server or browser storage.
internal sealed class BaccaratLicense {
    [DataContract] sealed class Request {
        [DataMember] public string key;
        [DataMember] public string device;
        [DataMember] public string nonce;
    }
    [DataContract] sealed class Reply {
        [DataMember(IsRequired=true)] public bool ok { get; set; }
        [DataMember] public string error { get; set; }
        [DataMember] public string payload { get; set; }
        [DataMember] public string signature { get; set; }
    }
    [DataContract] sealed class Lease {
        [DataMember(IsRequired=true)] public int v { get; set; }
        [DataMember(IsRequired=true)] public string product { get; set; }
        [DataMember(IsRequired=true)] public long id { get; set; }
        [DataMember(IsRequired=true)] public string device { get; set; }
        [DataMember(IsRequired=true)] public string nonce { get; set; }
        [DataMember(IsRequired=true)] public long iat { get; set; }
        [DataMember(IsRequired=true)] public long exp { get; set; }
        [DataMember(IsRequired=true)] public long? license_exp { get; set; }
    }
    [DataContract] sealed class Saved {
        [DataMember] public string key;
        [DataMember] public string nonce;
        [DataMember] public long id;
        [DataMember] public Reply ticket;
        [DataMember] public long lastCheck;
    }

    readonly byte[] modulus, entropy;
    readonly string server, folder, cache, device, deviceHash;
    readonly Stopwatch elapsed = Stopwatch.StartNew();
    long until, deadline;
    int refreshing;
    public string Message { get; private set; }
    public bool HasSaved { get { return File.Exists(cache); } }
    public bool IsLocal { get { return server.StartsWith("http://127.0.0.1:",StringComparison.Ordinal); } }
    public bool Valid {
        get { return Now < Interlocked.Read(ref until) && elapsed.ElapsedMilliseconds < Interlocked.Read(ref deadline); }
    }
    static long Now { get { return DateTimeOffset.UtcNow.ToUnixTimeSeconds(); } }
    const string BadProof = "Không xác minh được giấy phép. Hãy kiểm tra ngày giờ của máy và thử lại.";
    const string LostServer = "Không kết nối được máy chủ cấp key.";
    const string StorageError = "Không thể lưu thông tin kích hoạt trên máy này.";
    const string TimeUp = "Giấy phép đã hết hạn hoặc cần được xác minh lại.";
    public string Reason { get { return String.IsNullOrEmpty(Message) ? TimeUp : Message; } }

    static byte[] Resource(string name) {
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (var buffer = new MemoryStream()) {
            if (stream == null) throw new InvalidDataException("Thiếu cấu hình bản quyền.");
            stream.CopyTo(buffer);
            return buffer.ToArray();
        }
    }
    public BaccaratLicense() {
        modulus = Resource("license.modulus");
        server = Encoding.UTF8.GetString(Resource("license.endpoint")).Trim().TrimEnd('/');
        var uri = new Uri(server, UriKind.Absolute);
        if (modulus.Length != 384 || (uri.Scheme != Uri.UriSchemeHttps && !(IsLocal && uri.Host == "127.0.0.1")))
            throw new InvalidDataException("Cấu hình bản quyền không hợp lệ.");
        // The legacy Framework compiler targets a runtime that defaults to SSL 3.0 and TLS 1.0.
        if (!IsLocal) ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        entropy = Hash(modulus);
        folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                              "Baccarat", "Licenses", Hex(entropy).Substring(0,24));
        Directory.CreateDirectory(folder);
        cache = Path.Combine(folder,"license.dat");
        string path = Path.Combine(folder,"device.dat");
        if (!File.Exists(path)) {
            try { Write(path,Encoding.ASCII.GetBytes(RandomToken()),false); }
            catch (IOException) { if (!File.Exists(path)) throw; }
        }
        device = Encoding.ASCII.GetString(Read(path));
        if (!Regex.IsMatch(device, @"\A[a-f0-9]{64}\z")) throw new InvalidDataException("Mã cài đặt không hợp lệ.");
        deviceHash = Hex(Hash(Encoding.ASCII.GetBytes(device)));
    }
    static byte[] Hash(byte[] data) {
        using (var sha = SHA256.Create()) return sha.ComputeHash(data);
    }
    static string Hex(byte[] data) { return BitConverter.ToString(data).Replace("-","").ToLowerInvariant(); }
    static string RandomToken() {
        var data = new byte[32];
        using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(data);
        return Hex(data);
    }
    static byte[] Decode(string url) {
        string text = url.Replace('-','+').Replace('_','/');
        return Convert.FromBase64String(text.PadRight((text.Length+3)/4*4,'='));
    }
    static byte[] Pack<T>(T obj) {
        using (var stream = new MemoryStream()) {
            new DataContractJsonSerializer(typeof(T)).WriteObject(stream,obj);
            return stream.ToArray();
        }
    }
    static T Parse<T>(byte[] data) {
        using (var stream = new MemoryStream(data)) return (T)new DataContractJsonSerializer(typeof(T)).ReadObject(stream);
    }

    void Write(string path,byte[] data,bool replace) {
        string tmp = path + "." + Guid.NewGuid().ToString("N");
        try {
            File.WriteAllBytes(tmp, ProtectedData.Protect(data,entropy,DataProtectionScope.CurrentUser));
            if (replace && File.Exists(path)) File.Replace(tmp,path,null);
            else File.Move(tmp,path);
        } finally { if (File.Exists(tmp)) File.Delete(tmp); }
    }
    byte[] Read(string path) {
        if (new FileInfo(path).Length > 32768) throw new InvalidDataException();
        return ProtectedData.Unprotect(File.ReadAllBytes(path),entropy,DataProtectionScope.CurrentUser);
    }
    static bool KeyFormat(string key) {
        return key != null && Regex.IsMatch(key,@"\ABCR(?:-[A-HJ-NP-Z2-9]{5}){5}\z",RegexOptions.CultureInvariant);
    }
    static string Denial(string code) {
        switch (code) {
            case "locked": return "Key đã bị khóa. Hãy liên hệ người cấp key.";
            case "expired": return "Key đã hết hạn. Hãy gia hạn hoặc nhập key khác.";
            case "wrong_device": return "Key đang dùng trên máy khác. Hãy liên hệ người cấp để đổi máy.";
            case "activation_required": return "Liên kết máy đã được gỡ. Nhập key để kích hoạt lại.";
            case "invalid": return "Key không hợp lệ. Hãy kiểm tra và nhập lại.";
            case "rate_limited": return "Đã thử quá nhiều lần. Vui lòng chờ một phút.";
            default: return BadProof;
        }
    }

    // A connection failure can use a still-valid signed lease. A refusal, redirect,
    // malformed response or failed signature must never fall back to that lease.
    Reply Contact(Request body, bool activate) {
        var req = (HttpWebRequest)WebRequest.Create(server + (activate ? "/api/v1/activate/" : "/api/v1/verify/"));
        req.Method = "POST";
        req.ContentType = "application/json";
        req.AllowAutoRedirect = false;
        req.KeepAlive = false;
        req.Timeout = req.ReadWriteTimeout = 6000;
        req.ServicePoint.Expect100Continue = false;
        if (IsLocal) req.Proxy = null;
        byte[] data = Pack(body);
        req.ContentLength = data.Length;
        HttpWebResponse response;
        try {
            using (var output = req.GetRequestStream()) output.Write(data,0,data.Length);
            response = (HttpWebResponse)req.GetResponse();
        } catch (WebException error) {
            response = error.Response as HttpWebResponse;
            if (response == null) {
                if (error.Status == WebExceptionStatus.ConnectFailure || error.Status == WebExceptionStatus.Timeout ||
                    error.Status == WebExceptionStatus.NameResolutionFailure || error.Status == WebExceptionStatus.ReceiveFailure ||
                    error.Status == WebExceptionStatus.ConnectionClosed) return null;
                throw;
            }
        }
        using (response) {
            int status = (int)response.StatusCode;
            if (status >= 500 && status < 600) return null;
            if (status != 200 && status != 403 && status != 429) throw new InvalidDataException();
            if (response.ContentLength > 8192) throw new InvalidDataException();
            var buffer = new byte[8193];
            int size = 0;
            using (var input = response.GetResponseStream()) {
                int n;
                while ((n = input.Read(buffer,size,buffer.Length-size)) > 0) {
                    size += n;
                    if (size > 8192) throw new InvalidDataException();
                }
            }
            Array.Resize(ref buffer,size);
            Reply result = Parse<Reply>(buffer);
            if (result == null || (status == 200) != result.ok) throw new InvalidDataException();
            return result;
        }
    }
    Lease CheckProof(Reply ticket,string nonce,long expectedId) {
        if (ticket == null || !ticket.ok || String.IsNullOrEmpty(nonce)) return null;
        byte[] data = Decode(ticket.payload);
        using (var rsa = new RSACng()) {
            rsa.ImportParameters(new RSAParameters { Modulus=modulus, Exponent=new byte[]{1,0,1} });
            if (!rsa.VerifyHash(Hash(data),Decode(ticket.signature),HashAlgorithmName.SHA256,RSASignaturePadding.Pss)) return null;
        }
        var lease = Parse<Lease>(data);
        long now = Now;
        if (lease.v != 1 || lease.product != "baccarat" || lease.device != deviceHash || lease.nonce != nonce ||
            lease.id <= 0 || (expectedId != 0 && lease.id != expectedId) || lease.iat <= 0 || lease.iat > now+300 ||
            lease.exp <= now || lease.exp <= lease.iat || lease.exp - lease.iat > 86400 ||
            (lease.license_exp.HasValue && lease.exp > lease.license_exp.Value)) return null;
        return lease;
    }

    bool Deny(string text) {
        Message = text;
        Interlocked.Exchange(ref until,0);
        return false;
    }
    public bool Verify() {
        if (!File.Exists(cache)) return Deny("");
        Saved saved;
        try { saved = Parse<Saved>(Read(cache)); }
        catch (Exception) { return Deny("Không đọc được giấy phép đã lưu. Vui lòng nhập lại key."); }
        if (saved == null || !KeyFormat(saved.key) || saved.id <= 0) return Deny(BadProof);
        return Check(saved,false);
    }
    public bool Activate(string raw) {
        string key = (raw ?? "").Trim().ToUpperInvariant();
        if (!KeyFormat(key)) return Deny("Nhập đầy đủ key bắt đầu bằng BCR- gồm 5 nhóm, mỗi nhóm 5 ký tự.");
        return Check(new Saved { key=key },true);
    }
    bool Check(Saved saved,bool activate) {
        string nonce = RandomToken();
        Lease proof;
        Reply result;
        try {
            result = Contact(new Request { key=saved.key, device=device, nonce=nonce },activate);
            if (result == null) {
                if (activate || saved.ticket == null) return Deny(LostServer + (IsLocal ? " Hãy mở máy chủ quản lý key trên máy này." : ""));
                proof = CheckProof(saved.ticket,saved.nonce,saved.id);
                if (proof == null || saved.lastCheck > Now + 300) return Deny(LostServer + " Cần kết nối để xác minh lại.");
            } else {
                if (!result.ok) return Refuse(saved,activate,Denial(result.error));
                proof = CheckProof(result,nonce,saved.id);
                if (proof == null) return Refuse(saved,activate,BadProof);
                saved.ticket = result;
                saved.nonce = nonce;
                saved.id = proof.id;
            }
        } catch (Exception) { return Refuse(saved,activate,BadProof); }
        saved.lastCheck = Math.Max(Now,saved.lastCheck);
        try { Write(cache,Pack(saved),true); }
        catch (Exception) { return Deny(StorageError); }
        Message = "";
        Interlocked.Exchange(ref deadline,elapsed.ElapsedMilliseconds + (proof.exp-Now)*1000);
        Interlocked.Exchange(ref until,proof.exp);
        return Valid;
    }
    bool Refuse(Saved saved,bool activate,string reason) {
        Deny(reason);
        if (!activate) {
            saved.ticket = null;
            saved.nonce = null;
            try { Write(cache,Pack(saved),true); }
            catch (Exception) {
                try { File.Delete(cache); } catch (Exception) {}
                return Deny(StorageError);
            }
        }
        return false;
    }
    public void Refresh(object state) {
        if (Interlocked.Exchange(ref refreshing,1) != 0) return;
        try { Verify(); }
        catch (Exception) { Deny(BadProof); }
        finally { Interlocked.Exchange(ref refreshing,0); }
    }
}
