// Test adapter compiled separately. The test authority is generated for each run.
using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;

class ActivationCheck {
    [STAThread]
    static int Main(string[] args) {
        Application.EnableVisualStyles();
        var app = Assembly.LoadFile(Path.GetFullPath(args[0]));
        var type = app.GetType("BaccaratLicense",true);
        var gate = Activator.CreateInstance(type);
        var key = Console.ReadLine();
        if (args[1] == "ui") {
            var form = (Form)Activator.CreateInstance(app.GetType("ActivationForm",true),gate);
            form.ShowInTaskbar = false;
            form.Opacity = 0;
            using (var timer = new Timer { Interval=100 }) {
                int ticks = 0;
                timer.Tick += delegate {
                    if (++ticks == 1) {
                        using (var image = new Bitmap(form.Width,form.Height)) {
                            form.DrawToBitmap(image,new Rectangle(Point.Empty,image.Size));
                            image.Save(Path.Combine(Path.GetTempPath(),"BaccaratActivationCheck.png"));
                        }
                        form.Controls.OfType<TextBox>().Single().Text = key;
                        form.AcceptButton.PerformClick();
                    }
                    if (ticks > 110) form.Close();
                };
                timer.Start();
                if (form.ShowDialog() != DialogResult.OK) {
                    Console.Error.WriteLine(type.GetProperty("Message").GetValue(gate));
                    return 1;
                }
            }
            form.Dispose();
            return 0;
        }
        bool result;
        if (args[1] == "verify") result = (bool)type.GetMethod("Verify").Invoke(gate,null);
        else result = (bool)type.GetMethod("Activate").Invoke(gate,new object[]{key});
        if (result != (bool)type.GetProperty("Valid").GetValue(gate)) return 3;
        if (!result) Console.Error.WriteLine(type.GetProperty("Message").GetValue(gate));
        return result ? 0 : 2;
    }
}
