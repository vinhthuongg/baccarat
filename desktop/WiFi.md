# Xem bàn Baccarat qua Wi-Fi

## Kích hoạt trên máy phát

Từ bản 1.1.30, hãy mở `mo-quan-ly-key.bat` trên máy tính chạy Baccarat. Trong **Quản lý key**, chọn **Cấp key**, nhập tên khách hàng, chọn thời hạn và sao chép key vừa tạo. Nếu chưa có mật khẩu tổng, xem [hướng dẫn quản trị](../key-server/README.md).

Mở `dist\Baccarat.exe`, dán key và chọn **Kích hoạt**. Lần sau dùng cùng tài khoản Windows, ứng dụng tự kiểm tra key đã lưu. Các điện thoại quét QR dùng phiên trên máy phát. Nếu chuyển sang máy hoặc tài khoản Windows khác, gỡ liên kết máy cũ trong trang quản trị trước rồi nhập lại key.

Ứng dụng kiểm tra khi mở và mỗi 5 phút trong phiên. Nếu máy chủ không khả dụng, giấy phép đã ký chỉ có hiệu lực đến mốc sớm hơn giữa ngày hết hạn và 24 giờ kể từ lần xác minh gần nhất. Khi bị từ chối, ứng dụng dừng cả phiên chia sẻ Wi-Fi. Bản HTML độc lập và các phiên bản EXE cũ không có kiểm tra này.

## Bắt đầu phát

1. Nếu phiên cũ còn chạy, chọn **Thoát công cụ** ở biểu tượng Baccarat trong khay hệ thống Windows. Mở `dist\Baccarat.exe` và kiểm tra tiêu đề **Baccarat · Bảng điều khiển**. Nếu cổng 8176 đang bận, ứng dụng dùng cổng 8177. Di chuột lên biểu tượng ở khay hệ thống để xem địa chỉ đang dùng. Trình duyệt lưu hồ sơ riêng theo cổng. Khi cổng 8176 đã trống, mở lại ứng dụng để trở về hồ sơ ban đầu.
2. Chọn **Phát luồng** rồi chọn tab nguồn hoặc tệp video. Chỉ chia sẻ nội dung mà bạn muốn người xem thấy. Với tab trực tiếp, giữ tiện ích đồng bộ bàn hoạt động để đồng bộ đồng hồ, kết quả và bảng cầu.
3. Ở mục **Xem qua Wi-Fi**, quét mã QR bằng điện thoại hoặc bấm **Sao chép liên kết**. Dùng trọn đường dẫn, gồm cả mã riêng sau số cổng. Mở link trong trình duyệt trên cùng mạng nội bộ. Máy phát có thể dùng dây mạng nối cùng router.
4. Dùng **Căn hình trên di động** để chỉnh khung hình. Thanh **Độ trễ** áp dụng cho hình và dữ liệu bàn. Khi vừa phát có độ trễ, chờ hết khoảng trễ để thấy hình đầu tiên. Giữ cửa sổ điều khiển mở.

Khi chưa lưu thiết lập, độ trễ bắt đầu ở 0 giây. Kéo thanh rồi thả để áp dụng, hoặc dùng phím mũi tên để chỉnh từng 0,01 giây. Bạn cũng có thể chỉnh trong cửa sổ PC của phiên đang phát. Mỗi cửa sổ điều khiển giữ giá trị riêng khi tải lại. Khi mở phiên mới, ứng dụng lấy mức trễ đã lưu gần nhất.

**Tắt chia sẻ Wi-Fi** ngắt người xem qua mạng và giữ các cửa sổ trên PC. **Bật chia sẻ Wi-Fi** tạo link mới. **Dừng** ngắt cả luồng và cổng xem. Khi đổi nguồn, hãy gửi lại link mới.

## Phạm vi chia sẻ

- Link mở bàn Mobile trên điện thoại, máy tính bảng hoặc máy tính. Có thể xem tối đa 16 kết nối đồng thời, tùy tốc độ mạng. Hình truyền qua Wi-Fi không có âm thanh.
- Người có link trên cùng mạng con xem được toàn bộ phần hình đang nằm trong khung Mobile. Kiểm tra khung xem trước và tránh để lộ thông tin riêng trong hình. Dữ liệu bàn gửi riêng chỉ gồm thông tin công khai. Mọi thiết bị trong phiên dùng chung số dư mô phỏng với máy phát. Tên trang chủ và tên Sexy được chỉnh riêng trên bảng điều khiển.
- Bảng điều khiển dùng `127.0.0.1:8176` trên máy phát. Ứng dụng tự chọn địa chỉ IPv4 nội bộ và mở cổng TCP 8178 hoặc một cổng còn trống. Link HTTP dùng mã ngẫu nhiên riêng cho mỗi phiên. Dùng trên mạng tin cậy vì đường truyền HTTP không được mã hóa.
- Ứng dụng không thay đổi cấu hình tường lửa hoặc router. Khi Windows hỏi quyền mạng, cho phép Baccarat trên **Mạng riêng** nếu đây là mạng tin cậy.

## Nếu không vào được

- Kiểm tra điện thoại đang dùng cùng Wi-Fi với máy phát. Wi-Fi khách hoặc chế độ cách ly thiết bị có thể ngăn kết nối.
- Nếu máy tính có nhiều kết nối, kiểm tra địa chỉ trên link thuộc mạng đang dùng. Khi đổi mạng, tắt rồi bật lại chia sẻ Wi-Fi để lấy link mới.
- Nếu hình có nhưng đồng hồ hiện chờ dữ liệu, kiểm tra trạng thái **Đã kết nối bàn** trên máy phát. Thử mở lại link mới nhất khi máy phát đổi nguồn.

## Kiểm thử khi phát triển

Từ thư mục gốc, chạy `powershell.exe -NoProfile -File .\scripts\check.ps1 -Ui` theo [hướng dẫn dự án](../README.md). Bản kiểm thử dùng key riêng và dữ liệu tạm. Trong lúc thử, chương trình mở một phiên Wi-Fi với video tạo từ canvas và đóng lại sau khi xong. Bộ kiểm tra gồm đồng bộ ví, hai điện thoại, đổi QR, phát trễ, bố cục và xử lý mất mạng.

Khi chạy thủ công, dùng `Baccarat.exe --serve --test-port` với key hợp lệ trên cổng 18176. Mở thêm hai máy chủ kiểm thử bằng `node desktop/tests/serve.mjs --test-port` và `node v79-mobile/tests/serve-checks.mjs`. Sau đó chạy `node desktop/tests/check.cjs Idle Delay` để thử riêng thanh độ trễ.
