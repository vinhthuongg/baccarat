# Baccarat

Ứng dụng Windows gồm bảng điều khiển, sảnh PC, V79 Mobile và tiện ích đồng bộ bàn. Máy chủ cấp key là dịch vụ riêng. Số dư, chip và lịch sử rút tiền thuộc ví mô phỏng. Dự án chưa kết nối dịch vụ chuyển tiền.

## Bắt đầu trên Windows

Cần Node.js 24, npm, Windows PowerShell và bộ biên dịch .NET Framework `csc.exe`. Lần đầu, npm tải esbuild 0.25.12. Chạy lệnh từ thư mục chứa tệp này.

| Việc cần làm | Lệnh hoặc tệp |
| --- | --- |
| Xem Mobile từ mã nguồn | `node v79-mobile/tests/serve-checks.mjs 8179 --source`, mở [trang cục bộ](http://127.0.0.1:8179/) |
| Kiểm tra nhanh dữ liệu và logic Mobile | `node --test --test-isolation=none v79-mobile/tests/data.test.mjs v79-mobile/tests/table.test.mjs` |
| Build thử và đối chiếu tài nguyên | `powershell.exe -NoProfile -File .\scripts\check.ps1` |
| Build bản phát hành trực tiếp, bỏ qua kiểm thử | Thoát bản chạy ở `dist\Baccarat.exe`, nhấp đúp `build.bat` |
| Quản lý key của phiên bản cũ | `mo-quan-ly-key.bat` |

Từ phiên bản 1.1.31, `Baccarat.exe` mở thẳng bảng điều khiển, không yêu cầu key hoặc kết nối máy chủ cấp phép. Thoát bản cũ trong khay hệ thống trước khi mở bản mới. Dữ liệu kích hoạt cũ trên máy được giữ nguyên.

Từ bản 1.1.36, mục **Tab trình duyệt** liệt kê các tab thường của từng hồ sơ Chrome hoặc Edge đã kết nối. Trong mỗi hồ sơ, tải thư mục `dist/DOM-Bridge` hoặc tải lại tiện ích nếu đã cài từ thư mục này. Mở **Đồng bộ bàn Baccarat**, đặt tên dễ nhận biết rồi chọn **Kết nối hồ sơ**. Xem [cách chọn tab và kiểm tra hình trước khi phát](desktop/WiFi.md#chọn-tab-từ-nhiều-hồ-sơ-chrome-và-edge).

Bản kiểm tra nằm trong `.artifacts/check/`. Có thể truyền `-EsbuildPath` để dùng esbuild có sẵn. Lệnh này không triển khai dịch vụ.

Bản phát hành gồm `dist/Baccarat.exe`, `dist/V79-Mobile/index.html` và `dist/V79-Mobile.zip`. Trong bản 1.1.32, chọn **Mở trang chủ** rồi quét mã **Trang chủ V79** để dùng chung giao diện, tên, ví và lịch sử rút điểm mô phỏng với PC. Bản ZIP chạy độc lập với ví riêng. EXE nhúng trang web và tiện ích đồng bộ. Để lấy bản tiện ích khớp với EXE, dùng nút tải trong bảng điều khiển.

Mỗi lần build Mobile, thư mục mới và ZIP được tạo cùng lúc trong thư mục tạm. Nếu thư mục cũ có tệp thêm, tệp đã sửa hoặc thiếu ZIP để đối chiếu, script giữ thư mục cũ dưới tên `V79-Mobile.previous-…` cạnh bản mới. Kiểm tra cảnh báo và lấy lại tệp cần giữ trước khi dọn bản cũ. Sửa giao diện tại `v79-mobile/src/` và `v79-mobile/styles/` để thay đổi được giữ qua lần build sau.

## Tìm đúng chỗ để sửa

| Phần | Điểm bắt đầu | Trách nhiệm |
| --- | --- | --- |
| Bảng điều khiển | `tool.html`, `web/control/` | Chọn nguồn, đặt tên, quản lý cửa sổ |
| PC | `index.html`, `web/lobby/` | Sảnh và dữ liệu danh sách bàn |
| Bàn PC | `web/table/table.js` | Chuyển bàn và vòng đời ván. `hands.js` vẽ bài, `chip-animation.js` điều khiển chuyển động, `roads.js` vẽ cầu |
| Logic dùng chung | `web/shared/` | `wagers.js` quản lý phiếu, `settlement.js` tính điểm và kết quả |
| Video và độ trễ | `web/studio/` | Nhận hình, đồng bộ dữ liệu và điều chỉnh phát trễ |
| V79 Mobile | [Hướng dẫn Mobile](v79-mobile/README.md) | `src/app.js` điều hướng, `src/table/` xử lý bàn, `src/wallet.js` quản lý ví |
| Tiện ích trình duyệt | `dom-bridge/manifest.json`, `worker.js` | Đọc trạng thái bàn. Sửa bộ giải mã ở các tệp `*-wire.js` trong thư mục này |
| Windows và Wi-Fi | [Hướng dẫn Wi-Fi](desktop/WiFi.md) | `BaccaratTool.cs` chạy máy chủ, `WifiSession.cs` giới hạn đường dẫn khách, `wifi-ledger.js` đồng bộ ví |
| Cấp phép cho bản cũ | [Quản trị và sao lưu](key-server/README.md) | Dịch vụ Django độc lập trong `key-server/portal/` |
| Đóng gói | `desktop/package.ps1`, `desktop/build.ps1`, `v79-mobile/build.ps1` | Chọn tài nguyên, biên dịch EXE và đóng gói Mobile |

Giữ thứ tự các thẻ `script defer` trong hai trang PC khi thay đổi phụ thuộc. Mobile dùng ES modules và nhập bộ giải mã từ thư mục `dom-bridge` cùng dự án. Bản Wi-Fi dùng các đường dẫn tương đối trong phiên nên bước đóng gói ánh xạ lại ba tệp công khai. Kiểm tra cả đường dẫn ở `WifiSession.cs` khi đổi tên tệp chia sẻ.

## Kiểm tra trước khi bàn giao

Để chạy thêm kiểm thử trình duyệt, cần Python 3.13, thư viện của máy chủ key, `playwright-core` và Chromium. Với máy mới có thể chuẩn bị như sau.

```powershell
python -m venv key-server\.venv
.\key-server\.venv\Scripts\python.exe -m pip install -r key-server\requirements.txt
npm.cmd install --no-save --package-lock=false playwright-core@1.65.2
.\node_modules\.bin\playwright-core.cmd install chromium
powershell.exe -NoProfile -File .\scripts\check.ps1 -Ui
```

Nếu máy đã có Chromium, có thể đặt `CHROMIUM_TEST_BINARY` trỏ đến tệp thực thi. Lệnh có `-Ui` dùng các cổng cục bộ 18176, 18791 và 8181–8183. Chạy trên mạng tin cậy vì chương trình sẽ mở một phiên Wi-Fi ngắn với hình thử.

| Nhóm kiểm thử | Nội dung |
| --- | --- |
| Mặc định | Kiểm thử Node, build riêng cả hai bản, đối chiếu tài nguyên, nội dung thư mục Mobile với ZIP và xác nhận EXE không nhúng mã kích hoạt |
| Thêm `-Ui` | Django, quản trị, sao lưu và khôi phục với dữ liệu tạm, khởi động EXE không cần key, giao diện PC và Mobile, QR, Wi-Fi, đồng bộ ví, lịch sử, độ trễ và giải mã DOM |

Để thử riêng bản Windows đã build, chạy `python desktop/tests/startup.py`. Thêm `--fallback` khi cả hai cổng 8176 và 8177 đang trống để thử khởi động trong khay hệ thống với cổng dự phòng. Xem [kiểm thử máy chủ key](key-server/README.md#kiểm-thử) nếu chỉ sửa Django.

`python desktop/tests/startup.py --ui` chạy cả `desktop/tests/home-parity.cjs`. Bài kiểm tra này so sánh cửa sổ trang chủ với liên kết QR trên trình duyệt cảm ứng ở 320, 360, 390, 430 và 480 px. Đặt `HOME_TEST_ENGINE=webkit` để kiểm tra phần này bằng WebKit khi đã cài trình duyệt đó. Khi thay ảnh AVIF trong `v79-mobile/media/banners` hoặc `v79-mobile/media/catalog`, cập nhật cả ảnh WebP cùng tên để trình duyệt chưa hỗ trợ AVIF hiển thị đúng.

## Dọn dự án

- Sửa mã nguồn ở các thư mục trong bảng. Các thư mục `dist/` và `.artifacts/` chứa kết quả build hoặc kiểm tra. Giữ bản phát hành cần dùng trước khi dọn chúng.
- Ảnh đối chiếu ở `docs/reference/`. Giao diện dùng `assets/` và `v79-mobile/media/`. Một số ảnh giống nhau vì hai giao diện có thể chạy độc lập. Kiểm tra cả tên ảnh ghép động trong JS trước khi bỏ tệp.
- Giữ `desktop/license-public.bin` để `key-server/deploy/transfer.py` đối chiếu khóa khi chuyển máy chủ cho bản cũ. Không đưa cơ sở dữ liệu, khóa ký riêng, mật khẩu hoặc bản sao lưu vào Git hay gói khách hàng. Thư mục `key-server/.venv/` có thể tạo lại từ `requirements.txt`.
