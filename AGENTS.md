# Quy tắc nội dung giao diện

Áp dụng cho mọi màn hình khách hàng và người vận hành sử dụng, gồm bản di động, sảnh PC, bảng điều khiển, trình xem Wi-Fi và tiện ích trình duyệt.

- Viết ngắn gọn theo ngôn ngữ đang chọn. Mô tả trạng thái thực tế và thao tác người dùng có thể làm. Kiểm tra cả tiêu đề trang, nội dung khi tải, thông báo, hộp thoại, trạng thái trống, trợ năng và chú giải.
- Không đưa nhãn nội bộ như Demo, Preview, Prototype, Sample, Mock UI, Development, Placeholder, Example hay nội dung tương đương vào giao diện bàn giao. Gỡ phần tử thừa và quy tắc tạo khoảng trống ngay trong mã nguồn.
- Giữ thông tin cần thiết để nhận biết tài khoản, chip và giao dịch mô phỏng, trạng thái thử nghiệm, quyền truy cập và chức năng chưa kết nối. Không mô tả một thao tác trên máy như một giao dịch tiền thật. Giữ hướng dẫn nhập liệu và chỉ báo có chức năng thực tế.
- Tách nội dung kiểm thử khỏi giao diện phát hành. Không thay tên khóa dữ liệu, sự kiện, lớp CSS hay giao thức chỉ vì chúng chứa từ khóa nội bộ.
- Khi sửa giao diện, chạy kiểm thử liên quan, kiểm tra bố cục hẹp và rộng, sau đó đối chiếu bản đóng gói với mã nguồn. Bộ kiểm tra nội dung và bố cục nằm ở `desktop/tests/ui-copy.cjs`.
