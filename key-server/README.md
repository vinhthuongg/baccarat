# Quản lý bản quyền Baccarat

## Máy chủ đang sử dụng

Từ ngày 15/12/2026, mở [trang quản lý key](https://27.102.128.151:9443/login/) hoặc nhấp đúp `mo-quan-ly-key.bat`. Dùng tài khoản và mật khẩu đã có. Các phiên đăng nhập và liên kết thiết lập mật khẩu cũ không được chuyển. Nếu cần, đăng nhập bằng superadmin để tạo liên kết mới cho admin.

- Bản VPS đầu tiên ở `dist\vps\Baccarat.exe`. Bản mới tạo bằng `build.bat` nằm ở `dist\Baccarat.exe`. Thoát bản cũ ở khay hệ thống trước khi mở bản VPS. Trên cùng tài khoản Windows, hai bản dùng chung thông tin kích hoạt đã lưu.
- Để chỉ build bản riêng, chạy `powershell.exe -NoProfile -File .\desktop\build.ps1 -LicenseServer https://27.102.128.151:9443 -OutputDirectory dist\vps` từ thư mục dự án. Nếu gọi trực tiếp `desktop/build.ps1` mà bỏ tham số máy chủ, bản build sẽ dùng máy cũ.
- Chỉ quản lý key trên VPS. Dữ liệu Windows được giữ lại tại thời điểm chuyển máy và không tiếp tục đồng bộ. Hai tệp `dung-quan-ly-key.bat` và `sao-luu-key.bat` chỉ tác động lên bản Windows. Không dùng bản này để cấp hoặc khóa key mới.
- Trên VPS, dịch vụ `baccarat-keys` tự khởi động cùng hệ thống. Mã nguồn ở `/opt/baccarat-keys/app`, dữ liệu ở `/var/lib/baccarat-keys`. Nginx nhận HTTPS cổng 9443 rồi chuyển tới cổng nội bộ 8791. Chứng chỉ IP dùng chung lịch gia hạn sẵn có. Kiểm tra bằng `systemctl status baccarat-keys nginx toolvip-cert-renew.timer`.

### Sao lưu và khôi phục VPS

Trong phiên SSH quản trị đã xác minh đúng VPS, chạy các lệnh sau. Chọn mật khẩu sao lưu riêng, dài ít nhất 15 ký tự. Bản sao mã hóa có cả dữ liệu và khóa ký. Lưu thêm một bản ngoài VPS ở nơi riêng tư, tách khỏi mật khẩu.

```bash
cd /opt/baccarat-keys/app
runuser -u baccarat-keys -- env KEY_HOME=/var/lib/baccarat-keys KEY_DOMAIN=27.102.128.151 /opt/baccarat-keys/venv/bin/python -B -c '
from datetime import datetime
from getpass import getpass
from pathlib import Path
import os, start
os.umask(0o077)
home = Path(os.environ["KEY_HOME"])
dest = home / datetime.now().strftime("BaccaratKeys-%Y%m%d-%H%M%S.bkr")
pw = getpass("Mật khẩu sao lưu: ")
if pw != getpass("Nhập lại: "):
    raise SystemExit("Mật khẩu không khớp.")
os.environ["DJANGO_SETTINGS_MODULE"] = "portal.settings"
import django
django.setup()
start.backup(home, dest, pw)'
```

Khi khôi phục, dừng mọi thay đổi dữ liệu và giữ riêng bản hiện hành. Dùng `start.py restore` với `KEY_HOME` trỏ tới thư mục trống thuộc tài khoản dịch vụ. Kiểm tra tính toàn vẹn SQLite, số tài khoản, key, liên kết máy và khóa công khai trước khi chuyển dịch vụ sang dữ liệu phục hồi. Không ghi đè cơ sở dữ liệu đang chạy. Chỉ quay lại bản Windows cũ nếu đã đối chiếu mọi thay đổi phát sinh trên VPS.

## Máy chủ Windows cũ

1. Chỉ khi cần chạy riêng bản Windows để phục hồi, sau khi đã dừng máy chủ chính, dùng `key-server\start.bat open` từ thư mục dự án. Trên máy mới cần có Python 3.13 và Internet trong lần cài thư viện đầu tiên. Trên máy hiện tại các thư viện đã được cài trong key-server/.venv.
2. Lần đầu, trình duyệt mở biểu mẫu đặt mật khẩu cho **superadmin** với mã thiết lập được điền sẵn. Đặt mật khẩu riêng dài ít nhất 15 ký tự. Mã dùng một lần trong 30 phút. Nếu hết hạn, mở lại tệp .bat. Nếu trình duyệt không tự mở, truy cập http://127.0.0.1:8791/ và dùng mã trong %LOCALAPPDATA%\BaccaratKeys\setup.txt. Tệp được xóa sau khi đặt mật khẩu.
3. Đăng nhập, vào **Tài khoản → admin → Tạo liên kết**. Sao chép và mở liên kết trong cửa sổ riêng tư trên cùng máy để đặt mật khẩu thứ hai. Không chia sẻ liên kết với người khác ngoài chủ tài khoản. Liên kết mới thay thế liên kết cũ và hết hạn sau 30 phút. Chưa có mật khẩu thì chưa đăng nhập được.
4. Từ **Quản lý key → Cấp key**, nhập tên khách và chọn 1, 7, 30, 90, 365 ngày hoặc vĩnh viễn. Sao chép key ngay khi tạo. Khi mất key, hãy khóa key cũ rồi cấp lại. Trong danh sách, tìm theo tên, người cấp hoặc 5 ký tự cuối.
5. Dùng **Quản lý** ở từng dòng để khóa, mở khóa, gia hạn hoặc gỡ liên kết máy. Bấm dấu ba chấm ở thanh điều hướng để đổi mật khẩu hoặc đăng xuất.
6. Nhấp đúp **dung-quan-ly-key.bat** để dừng máy chủ. Nếu có cửa sổ dòng lệnh đang chạy máy chủ, có thể dùng Ctrl+C. Đóng tab trình duyệt vẫn để máy chủ tiếp tục chạy. Sau khi khởi động lại Windows, hãy mở lại bằng tệp .bat.

Chỉ **superadmin** được xem toàn bộ nhật ký, quản lý tất cả key và quản lý tài khoản cấp key. **admin** chỉ xem và quản lý các key mình cấp. Khóa tài khoản admin sẽ hủy mật khẩu và phiên đăng nhập, giữ nguyên các key đã cấp. Sau khi mở khóa, tạo liên kết mới. Nếu chủ máy quên mật khẩu tổng, từ thư mục key-server dùng lệnh sau trên máy quản trị, sau khi đã hoàn tất thiết lập lần đầu.

```powershell
.\.venv\Scripts\python.exe start.py manage changepassword superadmin
```

## Dữ liệu và chuyển máy

- Dữ liệu riêng nằm trong **%LOCALAPPDATA%\BaccaratKeys** của tài khoản Windows đang dùng. Không gửi thư mục này hoặc bản sao lưu cho khách hàng. Chỉ giữ khóa ký riêng trên máy chủ quản trị. Không đổi tài khoản Windows khi mở nếu muốn dùng lại dữ liệu đã tạo.
- Nhấp đúp **sao-luu-key.bat**, đặt và xác nhận mật khẩu sao lưu. Giữ mật khẩu ở nơi riêng. Tệp BaccaratKeys-*.bkr tạo ở thư mục dự án chứa CSDL, bí mật xác thực và khóa ký được mã hóa bằng AES-GCM. Bản sao loại bỏ phiên đăng nhập và lời mời đặt mật khẩu. Không thể phục hồi nếu mất mật khẩu sao lưu.
- Để phục hồi trên Windows khác, cài Python và các thư viện theo requirements.txt. Từ thư mục key-server, dùng lệnh dưới trước khi khởi động. Chỉ phục hồi vào thư mục dữ liệu trống.
```powershell
.\.venv\Scripts\python.exe start.py restore "D:\backup\ban-sao.bkr"
```

## Khi chuyển sang VPS khác

1. Ngừng thay đổi dữ liệu ở máy cũ, tạo bản sao cuối và dừng máy chủ cũ. Chuyển riêng bản sao đã mã hóa cùng mã nguồn key-server lên VPS qua kênh riêng. Không chuyển thư mục .venv của Windows. Không chạy hai cơ sở dữ liệu độc lập cùng cấp key.
2. Dùng tài khoản hệ thống riêng, Python 3.12 hoặc 3.13 trên Linux và thư mục dữ liệu chỉ chủ sở hữu truy cập. Thực hiện trong thư mục key-server. Thay tên miền và đường dẫn bằng giá trị thực tế.
```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
export KEY_HOME="$HOME/baccarat-data"
export KEY_DOMAIN="ten-mien-quan-tri-cua-ban"
.venv/bin/python start.py restore "$HOME/ban-sao.bkr"
.venv/bin/python start.py manage check --deploy
.venv/bin/python start.py serve
```
3. Lưu hai biến môi trường trong cấu hình dịch vụ khởi động tự động. Máy chủ chỉ lắng nghe 127.0.0.1:8791. Cần cấu hình Nginx hoặc Caddy trên cùng VPS, DNS, chứng chỉ HTTPS và tường lửa trước khi cho máy khách kết nối. Proxy phải đặt đúng Host, ghi đè X-Forwarded-Proto bằng https và X-Forwarded-For bằng IP thực của kết nối. Không đưa cổng 8791 ra Internet. Giới hạn các đường dẫn quản trị cho VPN hoặc IP quản trị và giới hạn tần suất truy cập API tại proxy. Xem [danh sách kiểm tra triển khai Django](https://docs.djangoproject.com/en/5.2/howto/deployment/checklist/).
4. Kiểm tra đăng nhập, số key, khóa công khai, cấp và thu hồi key, khôi phục và sao lưu định kỳ trước khi chuyển máy khách sang tên miền mới. Tạo lại liên kết thiết lập còn dở. Bản hiện tại chạy một tiến trình Waitress và SQLite. Khi tăng tải cần đánh giá PostgreSQL, bộ nhớ đệm chung và kiểm thử tải.

## Build ứng dụng sau khi chuyển máy chủ

Lệnh dưới chạy trong PowerShell ở thư mục gốc dự án. Thay địa chỉ HTTPS bằng tên miền thực tế trước khi chạy. Bản build dùng khóa công khai `desktop/license-public.bin` đã lưu trong dự án. Giữ nguyên khóa ký khi phục hồi lên VPS và đối chiếu khóa công khai trước khi phát hành. Chỉ phân phối bản EXE trỏ tới máy chủ đã thiết lập HTTPS, không gửi máy chủ quản trị kèm ứng dụng.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\desktop\build.ps1 -LicenseServer "https://ten-mien-quan-tri-cua-ban" -OutputDirectory .\dist\vps
```

`build.bat` tạo bản phát hành kết nối VPS hiện tại. Khi đổi máy chủ, cập nhật cả địa chỉ trong `build.bat` và liên kết đăng nhập trong `mo-quan-ly-key.bat`. Để thử ứng dụng với máy chủ và khóa tạm, chạy `powershell.exe -NoProfile -File .\scripts\check.ps1 -Ui` từ thư mục gốc sau khi [chuẩn bị môi trường](../README.md#kiểm-tra-trước-khi-bàn-giao).

## Giao tiếp với ứng dụng

- POST /api/v1/activate/ để liên kết thiết bị lần đầu. POST /api/v1/verify/ để kiểm tra định kỳ. Chỉ gửi JSON gồm ba chuỗi **key**, **device**, **nonce**. Dùng mã cài đặt ngẫu nhiên, ổn định cho device và mã ngẫu nhiên mới cho nonce, mỗi chuỗi từ 16 đến 128 ký tự chữ ASCII, số, gạch ngang hoặc gạch dưới. Không gửi mật khẩu, dữ liệu ngân hàng hoặc thông tin phần cứng cá nhân.
- Key bắt đầu tính hạn khi kích hoạt lần đầu. Gỡ máy không thay đổi ngày hết hạn. Gia hạn key hết hạn tính từ thời điểm gia hạn. Khóa key có hiệu lực từ lần xác minh tiếp theo. Giấy phép đã ký còn dùng được ngoại tuyến tối đa 24 giờ hoặc đến ngày hết hạn, tùy mốc nào đến trước.
- Thành công trả về ok, payload và signature. Hai trường cuối là Base64URL bỏ dấu đệm. Kiểm chữ ký RSA-PSS SHA-256, MGF1 SHA-256, salt 32 byte trên chính các byte payload đã giải mã. Ghim public.pem từ máy chủ tin cậy vào ứng dụng. Đối chiếu trường v bằng 1, product bằng baccarat, device bằng SHA-256 dạng hex của mã cài đặt, nonce đúng yêu cầu, id đúng key đã liên kết và iat, exp, license_exp theo giây UTC. Không lấy lại khóa công khai từ máy chủ chưa xác thực để thay khóa đã ghim. GET /api/v1/public-key/ cung cấp khóa công khai để đối chiếu.
- HTTP 403 trả về invalid, locked, expired, activation_required hoặc wrong_device. Không sử dụng giấy phép cũ sau khi nhận thông báo từ chối. HTTP 400 báo yêu cầu sai. HTTP 429 yêu cầu giảm tần suất gọi. Ứng dụng kiểm tra khi mở và mỗi 5 phút khi chạy.

## Kiểm thử

Chạy từ key-server bằng Python trong môi trường riêng. Các lệnh này dùng dữ liệu tạm tách khỏi dữ liệu quản trị.

```powershell
.\.venv\Scripts\python.exe start.py manage test portal
.\.venv\Scripts\python.exe smoke.py
```

Kiểm thử giao diện cần Node.js, playwright-core trong NODE_PATH và đường dẫn Chromium trong CHROMIUM_TEST_BINARY. Cổng thử riêng là 18791. Phần kiểm tra sao lưu dùng dữ liệu tạm và không ghi mật khẩu ra đầu ra.
