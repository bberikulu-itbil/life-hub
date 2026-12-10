// K2Life.ai for Windows: the web app in a WebView2 window, plus what a browser cannot do:
// project folders on disk, a terminal (every command is confirmed in a native dialog), a file
// watcher for server backups, and self-update from the published version.json.
// Built with the C# 5 compiler of .NET Framework 4.8 (desktop/build.ps1), so no newer syntax.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("K2Life.ai")]
[assembly: System.Reflection.AssemblyProduct("K2Life.ai")]
[assembly: System.Reflection.AssemblyVersion(K2Life.App.Version + ".0")]
[assembly: System.Reflection.AssemblyFileVersion(K2Life.App.Version + ".0")]

namespace K2Life
{
    static class App
    {
        public const string Version = "1.0.0";
        public const string Site = "https://bberikulu-itbil.github.io/life-hub/";
        // Where version.json and the zips come from: the site, or the folder of the --url page while testing.
        public static string Base = Site;
        public static string Args = "";
        public static readonly string Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "K2Life");
        public static readonly string InstallDir = Path.Combine(Data, "app");
        public static readonly string Exe = Application.ExecutablePath;
        public static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 64 * 1024 * 1024 };

        [STAThread]
        static void Main(string[] args)
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            string url = Site; bool dev = false;
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--url" && i + 1 < args.Length) { url = args[++i]; dev = true; Base = new Uri(new Uri(url), ".").AbsoluteUri; }
                else if (args[i] == "--dev") dev = true;
            }
            Args = string.Join(" ", args.Select(a => "\"" + a.Replace("\"", "") + "\""));
            if (!dev && !Installed() && !Install()) return;
            bool first;
            using (var one = new Mutex(true, "K2Life.ai.desktop", out first))
            {
                if (!first && !dev) return; // one window; the running one stays
                Application.Run(new Shell(url, dev));
            }
        }

        static bool Installed()
        {
            return string.Equals(Path.GetFullPath(Path.GetDirectoryName(Exe)).TrimEnd('\\'), Path.GetFullPath(InstallDir).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);
        }

        // Run from a download: copy the app to %LOCALAPPDATA%\K2Life\app (updates write there without admin
        // rights), add Start menu and desktop shortcuts, start the installed copy.
        static bool Install()
        {
            var ask = MessageBox.Show("K2Life.ai осы компьютерге орнатылсын ба?\n\nОрны: " + InstallDir + "\nБастау мәзірі мен жұмыс үстеліне белгіше қосылады.",
                "K2Life.ai", MessageBoxButtons.YesNo, MessageBoxIcon.Question);
            if (ask != DialogResult.Yes) return true; // runs from where it is
            try
            {
                Directory.CreateDirectory(InstallDir);
                foreach (var f in Directory.GetFiles(Path.GetDirectoryName(Exe)))
                    File.Copy(f, Path.Combine(InstallDir, Path.GetFileName(f)), true);
                var target = Path.Combine(InstallDir, Path.GetFileName(Exe));
                Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "K2Life.ai.lnk"), target);
                Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "K2Life.ai.lnk"), target);
                Process.Start(target);
                return false;
            }
            catch (Exception e)
            {
                MessageBox.Show("Орнатылмады: " + e.Message, "K2Life.ai", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return true;
            }
        }

        static void Shortcut(string lnk, string target)
        {
            var shell = Type.GetTypeFromProgID("WScript.Shell");
            dynamic ws = Activator.CreateInstance(shell);
            dynamic s = ws.CreateShortcut(lnk);
            s.TargetPath = target;
            s.WorkingDirectory = Path.GetDirectoryName(target);
            s.Description = "K2Life.ai";
            s.Save();
        }
    }

    class Shell : Form
    {
        readonly WebView2 web = new WebView2();
        readonly string url, origin;
        readonly bool dev;
        string root;
        FileSystemWatcher watcher;
        readonly Dictionary<string, System.Threading.Timer> pending = new Dictionary<string, System.Threading.Timer>(StringComparer.OrdinalIgnoreCase);
        Dictionary<string, object> update; // the newer version found in the feed
        readonly string settingsFile = Path.Combine(App.Data, "settings.json");

        public Shell(string url, bool dev)
        {
            this.url = url; this.dev = dev;
            origin = new Uri(url).GetLeftPart(UriPartial.Authority);
            Text = "K2Life.ai";
            try { Icon = Icon.ExtractAssociatedIcon(App.Exe); } catch { }
            BackColor = Color.FromArgb(0xee, 0xf0, 0xf6);
            var area = Screen.PrimaryScreen.WorkingArea;
            Size = new Size(Math.Min(1280, area.Width - 80), Math.Min(860, area.Height - 60));
            StartPosition = FormStartPosition.CenterScreen;
            MinimumSize = new Size(380, 560);
            web.Dock = DockStyle.Fill;
            Controls.Add(web);
            root = LoadRoot();
            Load += async (s, e) => await Start();
        }

        async Task Start()
        {
            try
            {
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(App.Data, "WebView2"));
                await web.EnsureCoreWebView2Async(env);
            }
            catch (Exception e)
            {
                MessageBox.Show("WebView2 іске қосылмады: " + e.Message + "\n\nMicrosoft Edge WebView2 Runtime орнатылғанын тексер.", "K2Life.ai");
                Close(); return;
            }
            var core = web.CoreWebView2;
            core.Settings.AreDevToolsEnabled = dev;
            core.Settings.IsStatusBarEnabled = false;
            core.WebMessageReceived += OnMessage;
            core.NewWindowRequested += (s, e) =>
            {
                // Pages of the app (and the artifacts it opens) stay in WebView2 windows; other sites open in the browser.
                var u = e.Uri ?? "";
                if (u.StartsWith("http", StringComparison.OrdinalIgnoreCase) && !u.StartsWith(origin, StringComparison.OrdinalIgnoreCase))
                { e.Handled = true; Process.Start(u); }
            };
            core.DocumentTitleChanged += (s, e) => { Text = string.IsNullOrEmpty(core.DocumentTitle) ? "K2Life.ai" : core.DocumentTitle; };
            web.Source = new Uri(url);
            Watch();
            var t = new System.Windows.Forms.Timer { Interval = 6 * 3600 * 1000 };
            t.Tick += async (s, e) => await CheckUpdate();
            t.Start();
            await Task.Delay(8000);
            await CheckUpdate();
        }

        // ---------- the page ↔ host bridge ----------
        // The page sends {id, cmd, ...}; the reply is {id, ok, result | error}. Events are {event, ...}.
        void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!e.Source.StartsWith(origin, StringComparison.OrdinalIgnoreCase)) return; // only the app itself
            Dictionary<string, object> m;
            try { m = App.Json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson); } catch { return; }
            if (m == null) return;
            var id = Str(m, "id");
            Task.Run(async () =>
            {
                object result = null; string error = null;
                try { result = await Dispatch(Str(m, "cmd"), m); }
                catch (Exception ex) { error = ex.Message; }
                Post(new Dictionary<string, object> { { "id", id }, { "ok", error == null }, { "result", result }, { "error", error } });
            });
        }

        void Post(object msg)
        {
            var json = App.Json.Serialize(msg);
            if (IsDisposed) return;
            BeginInvoke((Action)(() => { if (web.CoreWebView2 != null) web.CoreWebView2.PostWebMessageAsJson(json); }));
        }

        async Task<object> Dispatch(string cmd, Dictionary<string, object> m)
        {
            switch (cmd)
            {
                case "info": return new Dictionary<string, object> { { "version", App.Version }, { "root", root }, { "update", update } };
                case "projects": Directory.CreateDirectory(root); return Directory.GetDirectories(root).Select(Path.GetFileName).Where(n => !n.StartsWith(".")).ToArray();
                case "list": return List(m);
                case "read": return Read(m);
                case "write": return Write(m);
                case "mkdir": Directory.CreateDirectory(PathOf(m, true)); return true;
                case "delete": return Delete(m);
                case "reveal": return Reveal(m);
                case "run": return await Run(m);
                case "pick_root": return UI(() => PickRoot());
                case "check_update": await CheckUpdate(); return update;
                case "update": return await ApplyUpdate();
                default: throw new Exception("белгісіз команда: " + cmd);
            }
        }

        static string Str(Dictionary<string, object> m, string k) { object v; return m.TryGetValue(k, out v) && v != null ? Convert.ToString(v) : ""; }

        T UI<T>(Func<T> f) { return (T)Invoke(f); }

        // ---------- the project folder ----------
        string LoadRoot()
        {
            try
            {
                var s = App.Json.Deserialize<Dictionary<string, object>>(File.ReadAllText(settingsFile));
                var r = Str(s, "root");
                if (r != "") return r;
            }
            catch { }
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "K2Life");
        }

        object PickRoot()
        {
            using (var d = new FolderBrowserDialog { Description = "K2Life жобалары сақталатын папка", SelectedPath = root })
            {
                if (d.ShowDialog(this) != DialogResult.OK) return root;
                root = d.SelectedPath;
                Directory.CreateDirectory(App.Data);
                File.WriteAllText(settingsFile, App.Json.Serialize(new Dictionary<string, object> { { "root", root } }));
                Watch();
                return root;
            }
        }

        // A path inside a project of the root folder; anything that leads outside is refused.
        string PathOf(Dictionary<string, object> m, bool create = false)
        {
            var project = Str(m, "project");
            if (project == "" || project.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || project.StartsWith(".")) throw new Exception("жоба папкасының аты дұрыс емес");
            var dir = Path.GetFullPath(Path.Combine(root, project));
            if (create) Directory.CreateDirectory(dir);
            var rel = Str(m, "path").Replace('/', '\\').TrimStart('\\');
            var full = Path.GetFullPath(Path.Combine(dir, rel));
            if (!(full + "\\").StartsWith(dir + "\\", StringComparison.OrdinalIgnoreCase)) throw new Exception("жоба папкасынан тыс жол");
            return full;
        }

        object List(Dictionary<string, object> m)
        {
            var dir = PathOf(m, true);
            if (!Directory.Exists(dir)) throw new Exception("папка жоқ");
            var dirs = new DirectoryInfo(dir).GetDirectories().Where(d => (d.Attributes & FileAttributes.Hidden) == 0)
                .Select(d => (object)new Dictionary<string, object> { { "name", d.Name }, { "dir", true }, { "mtime", Ms(d.LastWriteTimeUtc) } });
            var files = new DirectoryInfo(dir).GetFiles().Where(f => (f.Attributes & FileAttributes.Hidden) == 0)
                .Select(f => (object)new Dictionary<string, object> { { "name", f.Name }, { "dir", false }, { "size", f.Length }, { "mtime", Ms(f.LastWriteTimeUtc) } });
            return dirs.OrderBy(d => ((Dictionary<string, object>)d)["name"]).Concat(files.OrderBy(f => ((Dictionary<string, object>)f)["name"])).ToArray();
        }

        static long Ms(DateTime utc) { return (long)(utc - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds; }

        object Read(Dictionary<string, object> m)
        {
            var f = PathOf(m);
            var info = new FileInfo(f);
            if (!info.Exists) throw new Exception("файл жоқ");
            if (info.Length > 20 * 1024 * 1024) throw new Exception("файл тым үлкен (20 МБ-тан асады)");
            var bytes = File.ReadAllBytes(f);
            bool binary = bytes.Take(8000).Any(b => b == 0);
            return new Dictionary<string, object> { { "size", info.Length }, { "mtime", Ms(info.LastWriteTimeUtc) },
                { binary ? "base64" : "text", binary ? Convert.ToBase64String(bytes) : new UTF8Encoding(false).GetString(bytes).TrimStart('﻿') } };
        }

        object Write(Dictionary<string, object> m)
        {
            var f = PathOf(m, true);
            Directory.CreateDirectory(Path.GetDirectoryName(f));
            if (m.ContainsKey("base64")) File.WriteAllBytes(f, Convert.FromBase64String(Str(m, "base64")));
            else File.WriteAllText(f, Str(m, "text"), new UTF8Encoding(false));
            return Ms(new FileInfo(f).LastWriteTimeUtc);
        }

        // To the Recycle Bin, never a hard delete.
        object Delete(Dictionary<string, object> m)
        {
            var f = PathOf(m);
            if (Str(m, "path").Trim('/', '\\') == "") throw new Exception("жоба папкасының өзі өшірілмейді");
            var ok = UI(() => MessageBox.Show(this, "Себетке жіберілсін бе?\n\n" + f, "K2Life.ai", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes);
            if (!ok) throw new Exception("бас тартылды");
            if (Directory.Exists(f)) Microsoft.VisualBasic.FileIO.FileSystem.DeleteDirectory(f, Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs, Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
            else Microsoft.VisualBasic.FileIO.FileSystem.DeleteFile(f, Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs, Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
            return true;
        }

        object Reveal(Dictionary<string, object> m)
        {
            var f = Str(m, "project") == "" ? root : PathOf(m, true);
            Directory.CreateDirectory(root);
            Process.Start("explorer.exe", File.Exists(f) ? "/select,\"" + f + "\"" : "\"" + f + "\"");
            return true;
        }

        // ---------- terminal ----------
        // Every command is shown in a native dialog first: neither the page nor the assistant can run anything
        // the user has not confirmed here.
        async Task<object> Run(Dictionary<string, object> m)
        {
            var command = Str(m, "command").Trim();
            if (command == "") throw new Exception("команда бос");
            var dir = PathOf(m, true);
            var who = Str(m, "by") == "ai" ? "Ассистент" : "Сен";
            var ok = UI(() => MessageBox.Show(this, who + " осы команданы орындағысы келеді:\n\n" + command + "\n\nПапка: " + dir + "\n\nОрындайын ба?",
                "K2Life.ai: терминал", MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes);
            if (!ok) return new Dictionary<string, object> { { "declined", true } };
            var psi = new ProcessStartInfo("powershell.exe", "-NoLogo -NoProfile -ExecutionPolicy Bypass -Command -")
            {
                WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
            };
            var output = new StringBuilder();
            var watch = Stopwatch.StartNew();
            using (var p = new Process { StartInfo = psi })
            {
                DataReceivedEventHandler add = (s, e) => { if (e.Data != null) lock (output) { if (output.Length < 200000) output.AppendLine(e.Data); } };
                p.OutputDataReceived += add; p.ErrorDataReceived += add;
                p.Start();
                p.BeginOutputReadLine(); p.BeginErrorReadLine();
                p.StandardInput.WriteLine("[Console]::OutputEncoding = [Text.Encoding]::UTF8");
                p.StandardInput.WriteLine(command);
                p.StandardInput.Close();
                var done = await Task.Run(() => p.WaitForExit(120000));
                if (!done) { try { p.Kill(); } catch { } }
                else p.WaitForExit();
                return new Dictionary<string, object> { { "code", done ? p.ExitCode : -1 }, { "timeout", !done }, { "ms", watch.ElapsedMilliseconds }, { "output", output.ToString() } };
            }
        }

        // ---------- changes → backups ----------
        // A saved file is reported to the page a few seconds after the last change; the page uploads it.
        void Watch()
        {
            if (watcher != null) watcher.Dispose();
            Directory.CreateDirectory(root);
            watcher = new FileSystemWatcher(root) { IncludeSubdirectories = true, NotifyFilter = NotifyFilters.FileName | NotifyFilters.LastWrite | NotifyFilters.Size };
            FileSystemEventHandler on = (s, e) => Changed(e.FullPath);
            watcher.Changed += on; watcher.Created += on;
            watcher.Renamed += (s, e) => Changed(e.FullPath);
            watcher.EnableRaisingEvents = true;
        }

        static readonly string[] Skip = { "\\node_modules\\", "\\.git\\", "\\bin\\", "\\obj\\", "\\.venv\\", "\\__pycache__\\" };

        void Changed(string full)
        {
            if (Skip.Any(x => full.IndexOf(x, StringComparison.OrdinalIgnoreCase) >= 0)) return;
            var name = Path.GetFileName(full);
            if (name.StartsWith("~$") || name.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase)) return;
            lock (pending)
            {
                System.Threading.Timer t;
                if (pending.TryGetValue(full, out t)) t.Dispose();
                pending[full] = new System.Threading.Timer(_ => Report(full), null, 3000, Timeout.Infinite);
            }
        }

        void Report(string full)
        {
            lock (pending) { pending.Remove(full); }
            try
            {
                var info = new FileInfo(full);
                if (!info.Exists || info.Length > 5 * 1024 * 1024) return;
                var rel = full.Substring(root.TrimEnd('\\').Length + 1);
                var cut = rel.IndexOf('\\');
                if (cut < 1) return; // files directly in the root belong to no project
                Post(new Dictionary<string, object> { { "event", "changed" }, { "project", rel.Substring(0, cut) }, { "path", rel.Substring(cut + 1).Replace('\\', '/') }, { "size", info.Length }, { "mtime", Ms(info.LastWriteTimeUtc) } });
            }
            catch { }
        }

        // ---------- updates ----------
        // version.json {version, zip, sha256, notes} is published with the site. A newer version is offered on
        // the page; «Жаңарту» downloads the zip, checks its SHA-256, swaps the files and restarts.
        async Task CheckUpdate()
        {
            try
            {
                string text;
                using (var c = new WebClient { Encoding = Encoding.UTF8 })
                {
                    c.Headers[HttpRequestHeader.CacheControl] = "no-cache";
                    text = await c.DownloadStringTaskAsync(new Uri(App.Base + "desktop/version.json?t=" + DateTime.UtcNow.Ticks));
                }
                var f = App.Json.Deserialize<Dictionary<string, object>>(text);
                if (Newer(Str(f, "version"), App.Version))
                {
                    update = f;
                    Post(new Dictionary<string, object> { { "event", "update" }, { "version", Str(f, "version") }, { "notes", Str(f, "notes") } });
                }
            }
            catch { /* offline: next time */ }
        }

        static bool Newer(string a, string b)
        {
            Version va, vb;
            return System.Version.TryParse(a, out va) && System.Version.TryParse(b, out vb) && va > vb;
        }

        async Task<object> ApplyUpdate()
        {
            if (update == null) throw new Exception("жаңа нұсқа жоқ");
            var ver = Str(update, "version");
            var dir = Path.Combine(App.Data, "update", ver);
            var zip = dir + ".zip";
            Directory.CreateDirectory(Path.GetDirectoryName(zip));
            using (var c = new WebClient()) await c.DownloadFileTaskAsync(new Uri(new Uri(App.Base), Str(update, "zip")), zip);
            string hash;
            using (var sha = SHA256.Create()) using (var s = File.OpenRead(zip)) hash = BitConverter.ToString(sha.ComputeHash(s)).Replace("-", "").ToLowerInvariant();
            if (hash != Str(update, "sha256").ToLowerInvariant()) { File.Delete(zip); throw new Exception("жүктелген файл тексеруден өтпеді"); }
            if (Directory.Exists(dir)) Directory.Delete(dir, true);
            ZipFile.ExtractToDirectory(zip, dir);
            var target = Path.GetDirectoryName(App.Exe);
            var script = Path.Combine(App.Data, "update.cmd");
            File.WriteAllText(script, string.Join("\r\n", new[] {
                "@echo off",
                ":wait",
                "tasklist /fi \"PID eq " + Process.GetCurrentProcess().Id + "\" | find \"" + Process.GetCurrentProcess().Id + "\" >nul && (timeout /t 1 /nobreak >nul & goto wait)",
                "robocopy \"" + dir + "\" \"" + target + "\" /e /r:3 /w:1 >nul",
                "start \"\" \"" + App.Exe + "\" " + App.Args,
            }), Encoding.ASCII);
            Process.Start(new ProcessStartInfo("cmd.exe", "/c \"" + script + "\"") { CreateNoWindow = true, UseShellExecute = false });
            BeginInvoke((Action)Close);
            return true;
        }
    }
}
