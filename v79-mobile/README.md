# V79 Mobile

Giao diện trang chủ di động, chạy cục bộ bằng HTML, CSS và JavaScript. Bản đóng gói không cần máy chủ. Giải nén V79-Mobile.zip rồi mở index.html.

## Phát triển

Từ thư mục v79-mobile, chạy `node tests/serve-checks.mjs 8179 --source`. Mở [trang xem trước](http://127.0.0.1:8179/). Chạy lệnh này để phục vụ cả ES modules và các bộ giải mã ở thư mục cùng cấp `../dom-bridge/`. Nhấn Ctrl+C để dừng.

- `index.html` khai báo khung trang, thanh dưới và hộp thoại dùng chung.
- `src/app.js` điều hướng theo URL và xử lý thao tác chung.
- `src/home.js`, `src/drawer.js` và `src/floating.js` dựng các vùng trang chủ.
- `src/login.js` và `styles/login.css` dựng màn hình xem trước `#login` theo khung 430 × 932. Nút Đăng nhập trên trang chủ và trong menu đều mở màn hình này. Nút Quay lại về danh mục trước đó hoặc về trang chủ khi mở trực tiếp.
- `src/member.js` và `styles/member.css` hiển thị thanh tiện ích của khách và thành viên. Hồ sơ mẫu, số dư ban đầu và danh mục tiện ích nằm trong `src/data.js`.
- `src/withdraw.js` và `styles/withdraw.css` dựng trang `#withdraw`. Nút **RÚT** trên trang chủ thành viên mở trang này. Trang dùng ví mô phỏng của trang chủ.
- `src/withdraw-report.js` và `styles/withdraw-report.css` dựng trang `#withdrawReport`. Hai trang dùng chung thanh tiêu đề trong `src/wallet-header.js`.
- `src/wallet.js` quản lý số dư sau mỗi ván. `src/session.js` giữ dữ liệu theo tab và dùng bộ nhớ của trang nếu trình duyệt chặn lưu trữ.
- `src/catalog.js` lọc dữ liệu theo tên, nhà cung cấp và danh sách đã xem hoặc yêu thích trong trình duyệt.
- `src/sexy.js` và `styles/sexy.css` dựng sảnh Casino Sexy. Dữ liệu tĩnh nằm trong `src/sexy-data.js`, hình ảnh trong `media/sexy/`.
- `src/carousel.js` xử lý vuốt, chuyển ảnh tự động và giảm chuyển động.
- `src/data.js` tập trung danh mục, nhãn, thứ tự thẻ và nội dung thông báo. Chuỗi ở đây là dữ liệu tĩnh tin cậy. Nếu thêm API, dùng textContent cho dữ liệu chưa xác thực.
- `styles/` chia theo khung chung, trang chủ, menu và danh mục. Mẫu đo ở 393 × 852, khung được giới hạn 480 px trên màn hình rộng.
- `media/` chứa tài nguyên hiển thị cục bộ và giấy phép phông Roboto.

## Sảnh Casino Sexy

Chọn **Casino Sexy** ở Hot Nhất hoặc chọn thẻ đầu trong **Casino**. Cả hai mở [sảnh trên máy](http://127.0.0.1:8179/#sexy). Sảnh mở ở nhóm Truyền Thống với 29 bàn. Vuốt ngang để xem sáu nhóm, cuộn dọc để tìm bàn và chạm thẻ để xem thống kê. Nút **Trò chơi** cuộn về đầu danh sách. **Thành viên** mở hồ sơ demo hoặc màn hình đăng nhập mẫu khi đang ở chế độ khách.

Chạm logo hoặc mũi tên trên cùng để trở lại trang trước. Nếu mở trực tiếp `#sexy`, hai nút này đưa về Hot Nhất. Bố cục lấy mốc 430 × 932 px với thẻ 310 × 172 px. Số liệu trên thẻ sảnh là mẫu tĩnh. Cả 29 thẻ Baccarat mở bàn riêng, các trò khác vẫn mở chi tiết. Mũi tên ở bàn khôi phục nhóm và vị trí cuộn tại sảnh.

## Bàn Baccarat di động

### Bản đi kèm Baccarat.exe

Lưu **Tên trang chủ V79** và **Tên hiển thị trên Sexy** riêng trên bảng điều khiển. Chọn **Mở trang chủ** hoặc **Mở Sexy** để mở cửa sổ tương ứng và hiện một mã QR. Từ trang chủ, chọn **RÚT** để mở ví. Khi chưa phát, mã Sexy mở sảnh. Khi đang phát, mã Sexy mở bàn đang phát.

Máy phát và mọi thiết bị quét mã cùng dùng một số dư mô phỏng và hai tên hiển thị. Mỗi thiết bị có phiếu cược và lịch sử rút điểm riêng. Người có liên kết có thể sử dụng số dư mô phỏng chung. Chỉ chia sẻ mã trên mạng tin cậy. Chọn **Tắt chia sẻ Wi-Fi** để kết thúc phiên.

Mở `dist/Baccarat.exe`, chọn **Tải tiện ích đồng bộ cho Chrome hoặc Edge** và nạp bản này trong Chrome hoặc Edge. Để cài từ tệp ZIP, mở trang Tiện ích, bật **Chế độ dành cho nhà phát triển**, chọn **Tải tiện ích đã giải nén** và mở thư mục chứa `manifest.json`. Nối tiện ích với khung bàn máy tính, chọn **Phát luồng** và chia sẻ tab đó. Chọn **Di động** hoặc **PC** trong **Cửa sổ Sexy trên máy này** và nhấn **Mở Sexy**. Có thể mở cả hai cửa sổ cùng lúc. Giữ Tool mở để duy trì luồng.

Hai màn hình lấy hình và dữ liệu công khai từ một lần chia sẻ. Mobile căn giữa vùng chia bài theo mặt bàn xanh và giữ nguyên tỷ lệ video. Khi không thấy rõ mặt bàn, khung hình ngang được căn giữa ở phần dưới. Hai bản dùng chung số dư mô phỏng của Tool, mỗi bản có phiếu riêng. Bỏ trống số dư để dùng chip không giới hạn. Xác nhận ghi nhận chip trong ví trên máy, không gửi lệnh cược đến tab nguồn. Phiếu thiếu kết quả được hoàn khi đổi bàn hoặc dừng. Nếu đóng hẳn cửa sổ trước khi bàn trả kết quả, Tool hoàn phiếu còn treo sau 10 phút.

Từ bản 1.1.3, PC và Mobile dùng chung `web/shared/wagers.js` để xử lý đặt chip, X2, Lặp lại, Hủy, Xác nhận và tính kết quả. Trên Mobile, bạn có thể đổi mệnh giá ngay cả khi bàn đang khóa. Khi bàn mở lại, chạm ô đang mở để thêm chip rồi bấm **Xác nhận**. Nếu bật phát trễ, hai màn hình mở và khóa từng ô theo hình đang xem. Hết giờ, bàn xóa phần chip chờ và giữ phiếu đã xác nhận.

Khi nhận nhiều lá cùng lúc, Mobile lật bài 3D theo cặp. Mỗi lá lật trong 520 ms, các lá mới trên cùng một tay bắt đầu cách nhau 100 ms. Lá thứ ba nằm ngang. Bật chế độ giảm chuyển động trên thiết bị để xem ngay mặt bài.

### Bản độc lập

[Mở bàn C08](http://127.0.0.1:8179/#sexy/baccarat-c08), [C07](http://127.0.0.1:8179/#sexy/baccarat-c07), [C05](http://127.0.0.1:8179/#sexy/baccarat-c05) hoặc chọn một bàn tại Truyền Thống. Khung 430 × 842 co theo màn hình. Ảnh studio lấy từ tệp C06 trong dự án, dùng chung cho các bàn. Số dư là mẫu. Bản này không phát video và không truyền chat.

Bảng cầu bên trái có 5 cột, mỗi cột 6 ván. Bên phải có cầu lớn 18 cột và 3 cầu phụ nằm ngang, mỗi cầu 12 cột. Nút **?** mở hướng dẫn. Hai ô màu hiển thị số lần Hổ và Long trong mô phỏng và khi nối bàn di động. Khi nối bàn máy tính, hai ô này hiện số đôi Nhà cái và đôi Tay con nếu nguồn hiển thị. Khi nguồn ẩn số đôi, bàn cộng Tiểu Hổ với Đại Hổ và Tiểu Long với Đại Long. Không cộng thêm Long Hổ đấu để tránh đếm trùng. Nếu thiếu số liệu, ô đó hiện dấu gạch ngang.

Khi cầu dài, mỗi bảng di động chừa một cột trống ở cuối. Bảng bên trái cuộn theo cột và hiển thị tối đa 24 ván. Ba cầu phụ có lưới riêng cho từng ký hiệu. Vòng tròn, chấm và gạch chéo giữ tỷ lệ khi đổi kích thước. Cầu lớn đánh dấu một ván hòa bằng gạch xanh lá và hiện số khi hòa liên tiếp. Ô có nền màu và vòng trắng chỉ hiện khi nguồn gửi dấu nổi bật của ô đó.

Bàn demo đếm ngược 15 giây rồi tự khóa các ô. Sau một giây, bàn hiển thị bốn lá úp và điểm 0–0. Hai bên lật bài theo cặp, điểm cập nhật sau khi lật. Lá thứ ba nằm ngang ở mép ngoài mỗi bên. Khoảng 1,9 giây sau khi bắt đầu lật lá cuối, bảng cầu cập nhật và huy hiệu WIN xuất hiện nếu một bên thắng. Vành vàng quay một vòng trong 5 giây, chữ WIN phóng lên trong 0,5 giây và đứng yên sau đó. Khi có kết quả hòa, ô Hòa chớp sáng và huy hiệu TIE vàng nằm chính giữa, phủ lên mép dưới ô Hòa và mép trên bảng điểm. Hai bên giữ nền tối, điểm Tay con màu xanh và điểm Nhà cái màu đỏ. Bằng điểm khi đang lật bài chưa làm hiện TIE. Kết quả giữ trong 7 giây trước khi chuyển ván. Sau ván 72, bàn xào bài 5 giây và bắt đầu bộ bài mới. Khi thiết bị bật giảm chuyển động, bàn hiển thị ngay kết quả mẫu và huy hiệu tĩnh. Chế độ DOM cập nhật ngay theo dữ liệu nhận được.

Huy hiệu WIN và TIE dùng hai ảnh PNG 114 × 114 px do chủ dự án cung cấp trong `media/table/`. Vành `icon_win_bg.png` xoay bên dưới mặt `icon_win_inside.png` đứng yên. Cả hai lớp cùng tâm và cùng kích thước 65,36 × 65,36 px ở chiều rộng bàn 430 px. Bản xem trên trình duyệt và bản đóng gói đều dùng cùng hai tệp cục bộ.

Bốn ô Tiểu Long, Đại Long, Đại Hổ và Tiểu Hổ giữ tỷ lệ ảnh gốc, căn giữa và cắt phần lề thừa. Ô Long Hổ đấu dùng vùng minh họa bắt đầu tại (172, 6) trong ảnh `media/table/side-bets.png` do chủ dự án cung cấp. Ảnh này đã có màu nền khi mở cược. CSS giới hạn vùng hiển thị phía trên chữ và điều chỉnh độ sáng khi khóa hoặc thắng. Tên, tỷ lệ, số liệu và chip vẫn là các phần tử riêng của từng nút.

Khi vào bàn, tên mẫu **PlayerV79** nằm trên số dư khả dụng. Sau 5 giây, tên ẩn đi và số dư phóng to. Chạm số dư để xem lại cả hai dòng trong 5 giây. Thông tin này chỉ dùng tại bàn mô phỏng và không được đọc từ tab nguồn. **Tùy chọn bàn** cho biết chế độ đang dùng.

- **Bàn mô phỏng** có hàng chip gồm 2K, 5K, 10K, 20K và 50K. Khi mở bàn, chip 2K được chọn sẵn. Chạm bánh răng để chọn cả 500 hoặc 1K. Chạm một hoặc nhiều ô để thêm chip. Ô giữa chỉ ghi Hòa và 1:8. Chip tròn đường kính khoảng 36,7 px ở chiều rộng bàn 430 px, nằm đè lên chữ ở giữa từng ô. Chip 5K trên khay màu tím và khi đặt vào ô có viền vàng ô liu như ảnh mẫu. Hủy sẽ khôi phục màu đã xác nhận. Lặp lại giữ màu riêng của từng ô. Mỗi ô hiển thị riêng số chip chờ xác nhận bằng chữ trắng trên nền xám đậm, không có dấu cộng. Số đã xác nhận nằm trên nền vàng. Ví dụ khi đã xác nhận 2K, nhấn X2 sẽ hiện 2,000 ở trên và 2,000 ở dưới. Nhấn Xác nhận lần nữa để gộp thành 4,000. **X2** nhân đôi tổng đang hiển thị ở từng ô. **Xác nhận** ghi nhận phần vừa thêm trong ván mẫu. **Hủy** chỉ bỏ phần chưa xác nhận. Hết giờ, phần chưa xác nhận tự xóa. **Lặp lại** đưa số chip của lần xác nhận cuối về trạng thái chờ xác nhận ở ván mới. Giới hạn mẫu là 1M mỗi ô. Số tiền trên chip thắng được nhân đôi theo hiệu ứng mô phỏng, chip hoàn giữ nguyên. Không có giao dịch tiền thật. Thứ tự các ván trên bảng cầu mô phỏng là minh họa và được xóa khỏi màn hình khi nối DOM.
- **Bàn nối DOM** nhận chip mô phỏng tại các ô đang mở. Mất dữ liệu hoặc hết giờ sẽ khóa các nút và xóa chip chờ. Tiền, số người và tỷ lệ lấy từ các ô công khai. Khi thiếu số liệu, bàn để trống các trường này. Giới hạn mặc định là 10-1M. Mặt bài chưa nhận diện giữ hình úp.

Đồng hồ đếm đến **1**, sau đó chuyển sang **Mở bài** ngay khi khóa cược, kể cả khi nguồn DOM gửi số 0. Thông báo “Bắt đầu đặt cược” và “Tạm ngừng đặt cược” hiển thị trong 2 giây khi trạng thái ván thay đổi. “xào bài” hiển thị trong lúc xào. Nếu nối nguồn giữa ván khi còn dưới 14 giây, bàn không phát lại thông báo bắt đầu. Ô thắng chớp theo chu kỳ 0,6 giây khi thiết bị cho phép chuyển động.

Trên bàn mô phỏng, xác nhận chip thành công sẽ hiện “Đặt cược thành công” trên nền xanh trong 1,4 giây. Nếu đã đặt chip Tay con hoặc Nhà cái, chạm cửa còn lại sẽ hiện “Ko được phép cược đối nghịch” trong 2 giây và giữ nguyên các chip đã đặt. Hủy hết chip đang chờ trên cửa đó để đổi bên nếu chưa xác nhận. Ô Hòa và các ô phụ vẫn dùng được.

Ví mô phỏng mới có **10,000.00** điểm. Trang chủ, sảnh Sexy, bàn và Rút tiền cùng đọc một ví khi mở từ cùng địa chỉ và cổng trong cùng hồ sơ trình duyệt. Chip đang chọn chỉ tạm giữ ở bàn. Sau khi xác nhận, mọi cửa sổ cùng cập nhật số dư. Rời bàn mô phỏng trước khi có kết quả sẽ hoàn chip đã xác nhận. Nếu đóng cửa sổ đột ngột, ứng dụng kiểm tra và hoàn các khoản còn treo sau 10 phút khi chạy lại.

Khi có kết quả, ví nhận lại vốn và lãi của các ô thắng cùng phần hoàn vốn khi hòa. Ví dụ, với 10,000.00 điểm, xác nhận 5K Nhà Cái sẽ còn 5,000.00. Nếu Nhà Cái thắng, ví nhận lại 5,000.00 vốn và 4,750.00 lãi, thành 14,750.00.

Bản độc lập lưu số dư và lịch sử trong `localStorage` với khóa `v79.practice.wallet.v2`, đọc phiên cũ của tab khi chưa có ví chung. Bản mở từ bảng điều khiển dùng hồ sơ `baccarat.display-profile.v1`. Mở trực tiếp tệp HTML, đổi trình duyệt hoặc đổi địa chỉ máy chủ có thể tạo một ví khác. Chặn lưu trữ có thể khiến các tab không đồng bộ.

Khi có kết quả, bàn tính lãi hoặc lỗ ròng của tất cả chip đã xác nhận theo tỷ lệ của từng ô. Chip hoàn tính bằng 0. Hiệu ứng nhân đôi số trên chip thắng là phần minh họa. Thông báo “Thắng” có ảnh đồng xu và số dương, “Thua” có số âm. Cả hai hiện trong 2,5 giây. Bàn bỏ qua thông báo này khi không có chip đã xác nhận hoặc khi kết quả ròng bằng 0. Chế độ DOM không nhận thông báo cược riêng từ bàn nguồn. [Xem chip chờ, chip đã xác nhận và thông báo](http://127.0.0.1:8179/tests/reference.html).

### Kết nối

1. Trong Chrome hoặc Edge trên máy tính, tải lại tiện ích từ thư mục `dom-bridge` hoặc giải nén `DOM-Bridge.zip` và chọn thư mục chứa manifest.json. Dùng bản 1.13.1 để nhận số liệu từng ô từ nguồn máy tính.
2. Mở tab nguồn ở đúng bàn và chọn tiện ích **Đồng bộ bàn Baccarat**. Chọn khung bàn di động nếu có nhiều khung. Tiện ích có thể yêu cầu quyền đọc tên miền nhúng. Bộ đọc di động chỉ quan sát, không nạp mã tự bấm và không đọc thông báo tài khoản.
3. Chạy bản di động qua HTTP tại cổng 8179 trong cùng trình duyệt. Mở đúng mã bàn, mở **Tùy chọn bàn** ở góc trên bên phải, bấm **Chọn tab nguồn** và chọn chia sẻ đúng thẻ nguồn. Bản mở bằng file chỉ dùng mô phỏng. Việc chia sẻ tab cần trình duyệt có Capture Handle và yêu cầu người dùng chọn tab.
4. Chọn **Tùy chọn bàn → Ngắt chia sẻ**, dừng chia sẻ hoặc rời bàn để ngắt bên nhận. Bấm **Về bàn mô phỏng** trong menu để chạy lại bàn mô phỏng. Có thể ngắt bộ đọc tại tab nguồn bằng menu chuột phải của tiện ích. Khi tab nguồn thay khung hoặc đăng nhập lại, bấm **Tìm lại** trong tiện ích.

Mỗi lần đọc dùng dữ liệu từ một khung. Bản di động chỉ đọc chuỗi Capture Handle, không hiển thị hay ghi hình tab nguồn. Không nhận thông báo cược thành công, trả thưởng hoặc lỗ cá nhân vào giao diện. Khi chọn sai bàn hoặc mất tín hiệu, dữ liệu cũ bị xóa. Với nguồn di động, bảng cầu là canvas nên lịch sử chỉ bắt đầu từ các lần bộ đếm B/P/T và Total tăng đồng nhất sau lúc nối. Khi mất chuỗi ván, đổi shoe hoặc xào bài thì cầu bắt đầu lại. Với nguồn desktop v6/v7 có dữ liệu năm cầu, bản di động giải mã trực tiếp các cầu.

`src/table/table.js` quản lý vòng đời màn hình. `view.js` dựng giao diện, `chip-rack.js` vẽ hàng chip theo mệnh giá, `hands.js` vẽ lá bài và điểm, `feed.js` kiểm tra dữ liệu từng tab, `roads.js` vẽ cầu, `sample.js` chia bài và tính điểm, `practice.js` điều khiển thời gian và chip demo. Nguồn duy nhất của ba bộ giải mã là `../dom-bridge/`. Bản Mobile độc lập dùng esbuild để gộp các bộ giải mã vào `app.js`, còn bộ đóng gói EXE đưa chúng vào đường dẫn nội bộ của phiên Wi-Fi.

## Kiểm tra và đóng gói

Dùng Node.js 24 với npm và PowerShell. Chạy `node --test --test-isolation=none tests/data.test.mjs tests/table.test.mjs` để kiểm tra dữ liệu, ảnh và đồng bộ. Chạy `.\build.ps1` để tạo thư mục và tệp ZIP trong `../dist`. Để build riêng, chạy `.\build.ps1 -OutputDirectory ..\.artifacts\mobile`. Cả hai lệnh chạy từ `v79-mobile/`. Lần đầu cần tải esbuild 0.25.12 từ npm.

Sau khi build, chạy `node tests/serve-checks.mjs` từ thư mục này và mở [trang kiểm tra](http://127.0.0.1:8181/tests/dom.html). Bài kiểm tra dùng DOM mẫu và nguồn sự kiện giả lập, cần tệp `../dom-bridge/mobile-reader.js`. Khi chuyển mã nguồn sang máy khác, giữ `dom-bridge/` bên cạnh `v79-mobile/` cả khi build và kiểm thử. Máy chủ kiểm tra tự tắt sau 10 phút.

Trong dự án đầy đủ, mở [kiểm tra DOM máy tính](http://127.0.0.1:8181/tests/desktop.html) để kiểm tra bộ mã hóa và hai bên nhận bằng mẫu C06. Trang này dùng thêm các tệp trong `../web/table/` và `../web/studio/`. Dữ liệu đi qua luồng sự kiện giả lập. Muốn kiểm tra thao tác chia sẻ tab thật, hãy dùng Chrome hoặc Edge theo hướng dẫn kết nối.

Mở [kiểm tra bố cục](http://127.0.0.1:8181/tests/layout.html) để đo các vùng của bàn C08, phông chữ và lưới cầu ở 430 × 932, 412 × 915, 393 × 852 và 320 × 568 px. Khi kiểm tra bằng tay, thử trang chủ ở cả bốn chiều rộng. Chuyển qua chín danh mục, tìm kiếm không dấu, thêm và bỏ yêu thích, mở menu trái và đóng popup bằng Escape.

Khi triển khai bản mới qua máy chủ tĩnh có bộ nhớ đệm, tăng tham số `?v=` ở `index.html` và các đường dẫn import liên quan trong `src/app.js` và `src/table/` để giao diện và mã vẽ cầu được cập nhật cùng lúc.

## Phạm vi

Trang chủ dùng 55 thẻ Hot Nhất, 23 thẻ của năm nhóm nhà cung cấp và 48 mục đầu trong ba danh mục có bộ lọc. Hình ảnh và dữ liệu là ảnh chụp trạng thái nội dung tại thời điểm dựng. Các đề xuất không lấy dữ liệu thời gian thực. Popup khuyến mãi mở khi bấm banner hoặc Khuyến Mãi.

Chọn **Đăng nhập** rồi **Vào bằng tài khoản mẫu** để xem giao diện thành viên. Hai hàng thông tin là minh họa tĩnh. Không cần nhập tên hay mật khẩu. Mở **Tài khoản** hoặc menu trái và chọn **Đăng xuất** để về chế độ khách. Trạng thái tài khoản mẫu và dấu đã đọc thông báo được lưu trong `sessionStorage` của tab bằng khóa `v79.demo`. Chức năng yêu thích và lịch sử xem không thay đổi.

Chọn **RÚT** để xem **Thẻ ngân hàng**, **Ví ảo** hoặc **Ví điện tử**. Dấu **+** thêm thẻ hoặc ví mẫu trong lúc xem trang. Nhập số điểm rồi gõ ít nhất một ký tự mẫu vào ô **Mật khẩu rút tiền**. Ứng dụng chỉ hiển thị dấu chấm và không lưu nội dung đã gõ. Nhấn **Xác nhận** để trừ điểm trong ví mô phỏng và mở lịch sử. Dòng **Loại rút tiền** chỉ ghi tên phương thức đã chọn. Dòng **Ghi chú** để trống. Mỗi mục lịch sử có cột **Trạng thái**. Thanh cuối chỉ hiển thị **Tổng cộng** và số điểm. Không gửi giao dịch ra ngoài.

Nhấn biểu tượng góc trên bên phải của **Rút Tiền** để xem **Lịch sử rút tiền**. Chọn **Hôm nay**, **Hôm qua**, **Một tuần** hoặc mở lịch để chọn hai ngày và nhấn **Xác nhận**. Giao dịch hiển thị theo thứ tự mới nhất trước. Sau khi xác nhận, cột **Trạng thái** hiển thị **Đang xử lý** trong 60 giây đầu, **Đã ghi nhận trên máy** trong 30 giây tiếp theo và **Rút tiền thành công (mô phỏng)** màu xanh từ giây 90. Bộ lọc và tổng cộng cập nhật theo từng giao dịch. Thời gian tính từ lúc xác nhận, kể cả khi tải lại trang. Thay đổi trạng thái không trừ thêm điểm. Nếu chỉ mở lịch sử mà chưa xác nhận, mũi tên quay lại giữ thẻ, ví và số tiền đã chọn, đồng thời xóa nội dung ô mật khẩu mẫu.

Mã rút điểm mô phỏng có 12 chữ số. Sáu số đầu là `512238`, sáu số cuối được tạo ngẫu nhiên và giữ cả số 0 ở đầu. Mã được lưu cùng giao dịch và không trùng trong lịch sử của cùng ví. Giao dịch mẫu từ bản 1.1.9 được cấp mã khi mở bản mới mà không trừ điểm lần nữa. **Tổng cộng** chỉ tính các dòng khớp với bộ lọc.

Tên, số dư và số thông báo đều là dữ liệu mẫu. Nạp, Đăng ký và khôi phục mật khẩu chỉ mở thông báo. Không có xác thực, thanh toán hay đặt cược thật. Chức năng nối DOM chỉ có trong màn hình bàn Baccarat.
