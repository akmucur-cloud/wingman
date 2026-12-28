using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("Wingman Setup")]
[assembly: AssemblyProduct("Wingman")]
[assembly: AssemblyCompany("akmucurdev")]
[assembly: AssemblyVersion("1.1.0.0")]

static class Setup
{
    static Dictionary<string, string> text;

    static ZipArchive Payload() { return new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip")); }

    static void LoadText(string[] args)
    {
        using (var zip = Payload())
        using (var reader = new StreamReader(zip.GetEntry("app/lang.json").Open(), Encoding.UTF8))
        {
            var all = new JavaScriptSerializer().Deserialize<Dictionary<string, Dictionary<string, string>>>(reader.ReadToEnd());
            var lang = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
            foreach (var a in args) if (a.StartsWith("/lang:")) lang = a.Substring(6);
            text = all[all.ContainsKey(lang) ? lang : "en"];
        }
    }

    static bool SameFile(string file, ZipArchiveEntry entry)
    {
        if (!File.Exists(file) || new FileInfo(file).Length != entry.Length) return false;
        using (var sha = System.Security.Cryptography.SHA256.Create())
        using (var a = File.OpenRead(file))
        using (var b = entry.Open())
            return Convert.ToBase64String(sha.ComputeHash(a)) == Convert.ToBase64String(sha.ComputeHash(b));
    }

    static void Install()
    {
        var home = Environment.GetEnvironmentVariable("WINGMAN_HOME");
        if (string.IsNullOrEmpty(home)) home = Path.Combine(Environment.GetEnvironmentVariable("USERPROFILE"), ".wingman");
        var nodeDir = Path.Combine(home, "node");
        var temp = Path.Combine(Path.GetTempPath(), "wingman-setup-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(nodeDir);
        try
        {
            foreach (var old in Directory.GetFiles(nodeDir, "*.old")) try { File.Delete(old); } catch { }
            using (var zip = Payload())
                foreach (var entry in zip.Entries)
                {
                    var isNode = entry.FullName.StartsWith("node/");
                    var target = Path.Combine(isNode ? nodeDir : temp, entry.Name);
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    if (isNode && SameFile(target, entry)) continue;
                    if (File.Exists(target)) File.Move(target, target + "." + DateTime.Now.Ticks + ".old");
                    entry.ExtractToFile(target);
                }
            var info = new ProcessStartInfo(Path.Combine(nodeDir, "node.exe"), "\"" + Path.Combine(temp, "install.mjs") + "\"");
            info.UseShellExecute = false; info.CreateNoWindow = true; info.RedirectStandardError = true; info.WorkingDirectory = temp;
            info.StandardErrorEncoding = Encoding.UTF8;
            using (var p = Process.Start(info))
            {
                var error = p.StandardError.ReadToEnd();
                p.WaitForExit();
                if (p.ExitCode != 0) throw new Exception(error.Trim());
            }
        }
        finally { try { Directory.Delete(temp, true); } catch { } }
    }

    [STAThread]
    static int Main(string[] args)
    {
        LoadText(args);
        if (Array.IndexOf(args, "/S") >= 0)
        {
            try { Install(); return 0; } catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
        }
        Application.EnableVisualStyles();
        var form = new Form { Text = "Wingman", ClientSize = new Size(480, 210), FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, StartPosition = FormStartPosition.CenterScreen, Font = new Font("Segoe UI", 10), BackColor = Color.White };
        Icon big;
        using (var icon = Assembly.GetExecutingAssembly().GetManifestResourceStream("logo.ico")) form.Icon = new Icon(icon);
        using (var icon = Assembly.GetExecutingAssembly().GetManifestResourceStream("logo.ico")) big = new Icon(icon, 64, 64);
        var logo = new PictureBox { Image = big.ToBitmap(), SizeMode = PictureBoxSizeMode.Zoom, Bounds = new Rectangle(24, 24, 64, 64) };
        var title = new Label { Text = "Wingman", Font = new Font("Segoe UI Semibold", 18), Location = new Point(104, 20), AutoSize = true };
        var body = new Label { Text = text["setup.text"], Location = new Point(108, 62), MaximumSize = new Size(350, 0), AutoSize = true };
        var bar = new ProgressBar { Style = ProgressBarStyle.Marquee, Bounds = new Rectangle(24, 164, 300, 14), Visible = false };
        var button = new Button { Text = text["setup.button"], Bounds = new Rectangle(336, 152, 120, 36) };
        form.Controls.AddRange(new Control[] { logo, title, body, bar, button });
        form.AcceptButton = button;
        var busy = false;
        form.FormClosing += (s, e) => { if (busy) e.Cancel = true; };
        button.Click += async (s, e) =>
        {
            busy = true; button.Enabled = false; bar.Visible = true; body.Text = text["setup.working"];
            string error = null;
            try { await Task.Run((Action)Install); } catch (Exception x) { error = x.Message; }
            busy = false; bar.Visible = false;
            if (error == null) { body.Text = text["setup.done"]; await Task.Delay(2500); form.Close(); return; }
            body.Text = text["setup.failed"]; button.Enabled = true;
            MessageBox.Show(form, text["setup.failed"] + "\r\n\r\n" + error, "Wingman", MessageBoxButtons.OK, MessageBoxIcon.Error);
        };
        Application.Run(form);
        return 0;
    }
}
