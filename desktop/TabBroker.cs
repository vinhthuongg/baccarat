using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using JsonObject = System.Collections.Generic.Dictionary<string,object>;

internal static partial class BaccaratTool {
    // Loopback only. The broker exchanges metadata and WebRTC descriptions.
    // The video and board snapshots travel directly between the two peers.
    static class TabBroker {
        const int MaxSyncBytes = 4 * 1024 * 1024;
        const int MaxProfiles = 32, MaxTabs = 4096, MaxTotalTabs = 16384, MaxRequests = 32;
        const int MaxSdp = 65536;
        const string Json = "application/json; charset=utf-8";
        static readonly string Instance = Guid.NewGuid().ToString("D");
        static readonly Stopwatch Clock = Stopwatch.StartNew();
        static readonly object Gate = new object();
        static readonly List<Profile> Profiles = new List<Profile>();
        static readonly List<Pending> Requests = new List<Pending>();
        static readonly Timer Cleanup = new Timer(delegate { lock (Gate) Expire(); },null,3000,3000);

        sealed class Profile {
            public readonly string Id = Guid.NewGuid().ToString("D");
            public string Owner, Browser, Label;
            public List<Tab> Tabs;
            public long Updated;

            public bool CanShare(int tabId, string document) {
                return Tabs.Exists(t => t.id == tabId && t.document == document && t.shareable);
            }
        }

        // Only these fields are returned to the Tool. Never expose Owner,
        // extension credentials or an arbitrary JSON object from an extension.
        sealed class Tab {
            public int id, windowId, index;
            public string document, title, host, table;
            public bool shareable;
        }

        sealed class Pending {
            public string Id, Document, Offer, Answer, Error;
            public Profile Source;
            public int TabId;
            public long Until;
            public bool Waiting { get { return Offer != null; } }

            public void Complete(string answer, string error) {
                Offer = null;
                Answer = answer;
                Error = error;
                Until = Clock.ElapsedMilliseconds + 30000;
            }
        }

        static void Expire() {
            long now = Clock.ElapsedMilliseconds;
            Profiles.RemoveAll(p => now - p.Updated >= 18000);
            Requests.RemoveAll(r => now >= r.Until || !Profiles.Contains(r.Source));
        }

        static string Text(JsonObject data, string key, int max, bool allowEmpty = false) {
            object raw;
            string value = data.TryGetValue(key,out raw) ? raw as string : null;
            if (value == null || value.Length > max || (!allowEmpty && String.IsNullOrWhiteSpace(value)))
                throw new FormatException();
            return value;
        }

        static string Uuid(JsonObject data, string key) {
            Guid id;
            string text = Text(data,key,36);
            if (!Guid.TryParseExact(text,"D",out id) || id == Guid.Empty || text != id.ToString("D"))
                throw new FormatException();
            return text;
        }

        static int Number(JsonObject data, string key) {
            object value;
            if (!data.TryGetValue(key,out value) || !(value is int) || (int)value < 0)
                throw new FormatException();
            return (int)value;
        }

        static List<Tab> ReadTabs(JsonObject data) {
            object raw;
            var items = data.TryGetValue("tabs",out raw) ? raw as object[] : null;
            if (items == null || items.Length > MaxTabs) throw new FormatException();
            var ids = new HashSet<int>();
            var tabs = new List<Tab>(items.Length);
            foreach (var item in items) {
                var row = item as JsonObject;
                object enabled;
                if (row == null || !row.TryGetValue("shareable",out enabled) || !(enabled is bool))
                    throw new FormatException();
                var tab = new Tab {
                    id=Number(row,"id"), windowId=Number(row,"windowId"), index=Number(row,"index"),
                    document=Uuid(row,"document"),
                    title=Text(row,"title",512,true), host=Text(row,"host",255,true),
                    table=Text(row,"table",96,true), shareable=(bool)enabled
                };
                if (!ids.Add(tab.id) || tab.host.IndexOfAny(new[]{'/','\\','?','#','@'}) >= 0)
                    throw new FormatException();
                tabs.Add(tab);
            }
            return tabs;
        }

        static object Reject(out string status, string code, string reason) {
            status = code;
            return new {ok=false,error=reason};
        }

        static object Exchange(string action, string origin, JsonObject data, out string status) {
            status = "200 OK";
            if (action == "hello") return new {ok=true,service="baccarat-tabs/1",instance=Instance};
            var tabs = action == "sync" ? ReadTabs(data) : null;
            lock (Gate) {
                Expire();
                if (action == "list") {
                    var profiles = Profiles.Select(p => new {id=p.Id,browser=p.Browser,label=p.Label,tabs=p.Tabs}).ToArray();
                    return new {ok=true,profiles};
                }
                Profile profile = null;
                if (origin != Origin) {
                    if (Uuid(data,"instance") != Instance)
                        return Reject(out status,"409 Conflict","Hãy kết nối lại với bảng điều khiển.");
                    string owner = origin + "/" + Uuid(data,"secret");
                    profile = Profiles.Find(p => p.Owner == owner);
                    if (action == "leave") {
                        if (profile != null) Profiles.Remove(profile);
                        Requests.RemoveAll(r => r.Source == profile);
                        return new {ok=true};
                    }
                    if (action == "sync") {
                        string browser = Text(data,"browser",6), label = Text(data,"label",96);
                        if (browser != "Chrome" && browser != "Edge") throw new FormatException();
                        if ((profile == null && Profiles.Count >= MaxProfiles) ||
                            Profiles.Where(p => p != profile).Sum(p => p.Tabs.Count) + tabs.Count > MaxTotalTabs)
                            return Reject(out status,"429 Too Many Requests","Có quá nhiều hồ sơ hoặc tab đang kết nối.");
                        if (profile == null) {
                            profile = new Profile {Owner=owner};
                            Profiles.Add(profile);
                        }
                        profile.Browser = browser;
                        profile.Label = label;
                        profile.Tabs = tabs;
                        profile.Updated = Clock.ElapsedMilliseconds;
                        // Navigation keeps the tab ID. Invalidate both pending offers
                        // and answers the controller has not yet picked up.
                        foreach (var r in Requests) {
                            if (r.Source == profile && r.Error == null && !profile.CanShare(r.TabId,r.Document))
                                r.Complete(null,"Tab đã thay đổi hoặc đã đóng. Hãy chọn lại tab.");
                        }
                        var requests = Requests.Where(r => r.Source == profile && r.Waiting)
                            .Select(r => new {id=r.Id,tabId=r.TabId,document=r.Document,offer=r.Offer}).ToArray();
                        return new {ok=true,requests};
                    }
                }

                string id = Uuid(data,"id");
                var request = Requests.Find(r => r.Id == id);
                if (action == "request") {
                    string source = Uuid(data,"profile");
                    string document = Uuid(data,"document");
                    int tabId = Number(data,"tabId");
                    profile = Profiles.Find(p => p.Id == source);
                    if (profile == null || !profile.CanShare(tabId,document))
                        return Reject(out status,"404 Not Found","Tab đã thay đổi hoặc đã đóng. Hãy chọn lại tab.");
                    if (request != null) return Reject(out status,"409 Conflict","Yêu cầu đã tồn tại.");
                    if (Requests.Count >= MaxRequests)
                        return Reject(out status,"429 Too Many Requests","Có quá nhiều yêu cầu chia sẻ. Hãy thử lại sau.");
                    Requests.Add(new Pending {Id=id,Source=profile,TabId=tabId,Document=document,Offer=Text(data,"offer",MaxSdp),
                        Until=Clock.ElapsedMilliseconds+100000});
                    return new {ok=true};
                }
                if (action == "cancel") {
                    if (request != null) Requests.Remove(request);
                    return new {ok=true};
                }
                if (request == null || (action == "answer" && request.Source != profile))
                    return Reject(out status,"404 Not Found","Yêu cầu đã hết hạn hoặc bị hủy.");
                if (action == "answer") {
                    if (!request.Waiting) return Reject(out status,"409 Conflict","Yêu cầu đã được xử lý.");
                    if (!profile.CanShare(request.TabId,request.Document) ||
                        (data.ContainsKey("document") && Uuid(data,"document") != request.Document))
                        return Reject(out status,"409 Conflict","Tab đã thay đổi. Hãy chọn lại tab.");
                    if (data.ContainsKey("answer") == data.ContainsKey("error")) throw new FormatException();
                    if (data.ContainsKey("answer")) request.Complete(Text(data,"answer",MaxSdp),null);
                    else request.Complete(null,Text(data,"error",512));
                    return new {ok=true};
                }
                if (request.Waiting) return new {ok=true,state="waiting"};
                if (request.Error != null) return new {ok=true,state="failed",error=request.Error};
                return new {ok=true,state="ready",answer=request.Answer};
            }
        }

        static bool Allowed(string action, string origin) {
            switch (action) {
                case "hello": case "sync": case "leave": case "answer":
                    return Regex.IsMatch(origin,@"\Achrome-extension://[a-p]{32}\z");
                case "request": case "list": case "cancel": case "poll":
                    return origin == Origin;
                default: return false;
            }
        }

        // The main listener has already checked the exact loopback Host.
        // A browser form cannot supply the header. No endpoint grants CORS.
        public static void Handle(string action, Dictionary<string,string> fields, NetworkStream stream,
                                  byte[] header, int end, int size) {
            string origin, flag, type, length;
            int bytes;
            if (!fields.TryGetValue("Origin",out origin) || !Allowed(action,origin) ||
                !fields.TryGetValue("X-Baccarat-Tabs",out flag) || flag != "1") {
                Respond(stream,"403 Forbidden",Json,Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"Không có quyền truy cập.\"}"));
                return;
            }
            if (!fields.TryGetValue("Content-Type",out type) ||
                !type.Split(';')[0].Trim().Equals("application/json",StringComparison.OrdinalIgnoreCase) ||
                fields.ContainsKey("Transfer-Encoding") || !fields.TryGetValue("Content-Length",out length) ||
                !Int32.TryParse(length,NumberStyles.None,CultureInfo.InvariantCulture,out bytes) ||
                bytes < 2 || bytes < size-end || bytes > (action == "sync" ? MaxSyncBytes : 128*1024)) {
                Respond(stream,"400 Bad Request",Json,Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"Yêu cầu không hợp lệ.\"}"));
                return;
            }
            var packet = new byte[bytes];
            Buffer.BlockCopy(header,end,packet,0,size-end);
            var timer = Stopwatch.StartNew();
            for (int i=size-end; i<bytes;) {
                if (timer.ElapsedMilliseconds >= 5000) return;
                int count = stream.Read(packet,i,bytes-i);
                if (count == 0) return;
                i += count;
            }
            var json = new JavaScriptSerializer {MaxJsonLength=MaxSyncBytes,RecursionLimit=8};
            string status;
            byte[] response;
            try {
                var data = json.DeserializeObject(new UTF8Encoding(false,true).GetString(packet)) as JsonObject;
                if (data == null) throw new FormatException();
                object result = Exchange(action,origin,data,out status);
                json.MaxJsonLength = Int32.MaxValue;
                response = Encoding.UTF8.GetBytes(json.Serialize(result));
            } catch (Exception) {
                // A malformed extension payload must not stop the desktop listener.
                status = "400 Bad Request";
                response = Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"Dữ liệu tab không hợp lệ.\"}");
            }
            Respond(stream,status,Json,response);
        }
    }
}
