# Vạn Tượng Các — Wall Studio

Mở thư mục `hmla-mobile-fix` bằng VS Code Live Server hoặc chạy `python -m http.server 8000` trong thư mục đó. Trang chính mở Wall trực tiếp từ `index.html`. Trên điện thoại, dùng thanh **Hồ sơ**, **Âm nhạc**, **Truyện** để đến từng phần của Wall hoặc bấm **Thiết lập** để mở `studio.html`. Dùng cùng địa chỉ và cổng đã lưu dữ liệu trước đây để tiếp tục chỉnh sửa.

Để đăng Wall công khai, đặt `index.html`, `style.css` và `app.js` cạnh nhau ở đầu thư mục xuất bản của GitHub Pages.

- **Hồ sơ** — Chỉnh hồ sơ, ảnh và chủ đề rồi bấm **Lưu wall**. Trên điện thoại, bấm tab **Wall** để xem trước. Các tab chỉnh sửa vẫn hiện ở đầu màn hình.
- **Âm nhạc** — Tải tệp âm thanh hoặc video từ thiết bị, tối đa 50 MB. Ảnh đĩa tối đa 8 MB. Có thể chọn bài từ mục **Danh sách phát**, tua và lặp. Bài nhạc lưu từ link ở phiên bản cũ vẫn có thể đổi sang tệp trong mục **Sửa**.
- **Truyện** — Vào tab **Truyện** và bấm **Tạo bộ truyện**. Thêm ảnh bìa, mô tả, tag, màu sắc hoặc ảnh nền. Mở bộ truyện, bấm **Viết chương**, rồi chọn **Lưu bản nháp** hoặc **Đăng chương**. Trang đọc có mục lục và nút chuyển chương ở đầu và cuối. Nội dung truyện từ phiên bản cũ xuất hiện ở chương đầu.
- **Lưu trữ** — Hồ sơ và tùy chọn trình phát được lưu trong LocalStorage. Tệp nhạc, ảnh đĩa và bộ truyện được lưu trong IndexedDB của trình duyệt. Dữ liệu thuộc địa chỉ web và hồ sơ trình duyệt đang dùng.
- **Hiệu ứng** — Chọn tuyết, cánh hoa, ánh sáng, đom đóm hoặc mưa trong **Hồ sơ**. Hiệu ứng ở ảnh bìa tạm dừng khi cuộn qua ảnh. Thanh điều hướng trên điện thoại luôn ở đầu màn hình và cuộn nhẹ đến mục được chọn. Khi cuộn, nội dung hiện dần lúc vào vùng đọc và có thể hiện lại sau khi cuộn lên. Bản xuất giữ hiệu ứng đã chọn. Khi thiết bị bật chế độ giảm chuyển động, nội dung hiện ngay.
