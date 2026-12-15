using System;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

internal sealed class ActivationForm : Form {
    readonly BaccaratLicense license;
    readonly TextBox input = new TextBox();
    readonly Label notice = new Label();
    readonly Button submit = new Button();
    readonly Button retry = new Button();
    readonly CheckBox reveal = new CheckBox();
    bool busy;

    public ActivationForm(BaccaratLicense gate) {
        license = gate;
        Text = "Kích hoạt Baccarat";
        Font = new Font("Segoe UI",10);
        BackColor = Color.White;
        ForeColor = Color.FromArgb(20,40,59);
        AutoScaleDimensions = new SizeF(96,96);
        AutoScaleMode = AutoScaleMode.Dpi;
        StartPosition = FormStartPosition.CenterScreen;
        MinimizeBox = MaximizeBox = false;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        ClientSize = new Size(472,390);
        var brand = new Label { Text="Baccarat", BackColor=Color.FromArgb(16,37,57),
            ForeColor=Color.FromArgb(109,242,207), Font=new Font("Segoe UI",14,FontStyle.Bold),
            TextAlign=ContentAlignment.MiddleLeft, Padding=new Padding(26,0,0,0) };
        brand.SetBounds(0,0,472,57);
        Controls.Add(brand);
        var title = new Label { Text="Kích hoạt bản quyền", Font=new Font("Segoe UI",16,FontStyle.Bold) };
        title.SetBounds(26,76,420,36);
        Controls.Add(title);
        var help = new Label { Text="Nhập key đã được cấp để sử dụng Baccarat trên máy này.",
            ForeColor=Color.FromArgb(74,94,111) };
        help.SetBounds(28,119,416,44);
        Controls.Add(help);
        var label = new Label { Text="&Key bản quyền", AutoSize=true };
        label.Location = new Point(28,166);
        Controls.Add(label);
        input.AccessibleName = "Key bản quyền";
        input.SetBounds(29,192,414,31);
        input.Font = new Font("Consolas",13);
        input.UseSystemPasswordChar = true;
        input.MaxLength = 80;
        input.TabIndex = 0;
        Controls.Add(input);
        reveal.Text = "Hiện key";
        reveal.AutoSize = true;
        reveal.Location = new Point(28,229);
        reveal.TabIndex = 1;
        reveal.CheckedChanged += delegate { input.UseSystemPasswordChar = !reveal.Checked; };
        Controls.Add(reveal);
        notice.SetBounds(28,261,416,64);
        notice.ForeColor = Color.FromArgb(164,47,60);
        notice.AccessibleRole = AccessibleRole.Alert;
        notice.Text = gate.Message;
        Controls.Add(notice);
        submit.Text = "Kích hoạt";
        submit.SetBounds(293,331,150,40);
        submit.BackColor = Color.FromArgb(0,107,86);
        submit.ForeColor = Color.White;
        submit.FlatStyle = FlatStyle.Flat;
        submit.FlatAppearance.BorderSize = 0;
        submit.TabIndex = 2;
        submit.Click += delegate { Check(false); };
        Controls.Add(submit);
        retry.Text = "Kiểm tra lại";
        retry.FlatStyle = FlatStyle.Flat;
        retry.FlatAppearance.BorderColor = Color.FromArgb(206,215,224);
        retry.SetBounds(144,331,136,40);
        retry.TabIndex = 3;
        retry.Visible = gate.HasSaved;
        retry.Click += delegate { Check(true); };
        Controls.Add(retry);
        AcceptButton = submit;
        Shown += delegate { input.Focus(); };
        FormClosing += delegate(object sender, FormClosingEventArgs args) {
            if (busy && args.CloseReason == CloseReason.UserClosing) args.Cancel = true;
        };
    }

    async void Check(bool saved) {
        if (busy) return;
        string key = input.Text;
        busy = true;
        input.Enabled = submit.Enabled = reveal.Enabled = retry.Enabled = false;
        notice.ForeColor = Color.FromArgb(0,107,86);
        notice.Text = "Đang kiểm tra bản quyền…";
        bool ok = false;
        try {
            ok = await Task.Run(() => saved ? license.Verify() : license.Activate(key));
            notice.Text = license.Message;
        } catch (Exception) {
            notice.Text = "Không thể kiểm tra bản quyền. Vui lòng thử lại.";
        } finally { busy = false; }
        if (ok) {
            input.Clear();
            DialogResult = DialogResult.OK;
            return;
        }
        notice.ForeColor = Color.FromArgb(164,47,60);
        input.Enabled = submit.Enabled = reveal.Enabled = retry.Enabled = true;
        input.Focus();
        input.SelectAll();
    }
}
