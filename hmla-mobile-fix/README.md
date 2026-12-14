# Vạn Tượng Các — Wall Studio

Chạy bằng VS Code Live Server hoặc `python -m http.server 8000` trong thư mục dự án, rồi mở `http://localhost:8000`. Trang mặc định mở bản cố định trong `wall.html`. Mở `studio.html` trên cùng địa chỉ và cổng đã dùng trước đây để sửa dữ liệu của chủ wall.

- **Hồ sơ** — Chỉnh hồ sơ, ảnh và chủ đề rồi bấm **Lưu wall**. Trên điện thoại, dùng **Xem wall** để mở bản xem trước.
- **Âm nhạc** — Tải tệp âm thanh hoặc video từ thiết bị, tối đa 50 MB. Ảnh đĩa tối đa 8 MB. Có thể chọn bài từ mục **Danh sách phát**, tua và lặp. Bài nhạc lưu từ link ở phiên bản cũ vẫn có thể đổi sang tệp trong mục **Sửa**.
- **Truyện** — Vào tab **Truyện** và bấm **Tạo bộ truyện**. Thêm ảnh bìa, mô tả, tag, màu sắc hoặc ảnh nền. Mở bộ truyện, bấm **Viết chương**, rồi chọn **Lưu bản nháp** hoặc **Đăng chương**. Trang đọc có mục lục và nút chuyển chương ở đầu và cuối. Nội dung truyện từ phiên bản cũ xuất hiện ở chương đầu.
- **Lưu trữ** — Hồ sơ và tùy chọn trình phát được lưu trong LocalStorage. Tệp nhạc, ảnh đĩa và bộ truyện được lưu trong IndexedDB của trình duyệt. Dữ liệu thuộc địa chỉ web và hồ sơ trình duyệt đang dùng.
- **Xuất wall chỉ xem** — Tải xuống một `wall.html` mới từ Studio rồi dùng tệp đó để thay bản đang công bố. Tệp chứa hồ sơ, hiệu ứng, nhạc và ảnh đã tải lên, cùng các chương đã đăng. Ảnh hoặc nhạc lấy từ link ngoài vẫn phụ thuộc vào địa chỉ gốc. Bản chỉ xem luôn đọc từ tệp đã công bố mỗi lần tải lại.
- **Sao lưu toàn bộ** — Studio có nút tải bản JSON riêng gồm hồ sơ, tệp nhạc, ảnh, bộ truyện và bản nháp. Cất bản này ngoài thư mục web. Khi đưa lên host, có thể chỉ đưa `index.html` và `wall.html` lên. Bản chỉ xem cố định nội dung cho khách truy cập. Quyền thay tệp trên host do tài khoản quản trị host quản lý.
- **Hiệu ứng** — Studio dùng hiệu ứng đã chọn trong hồ sơ và bản chỉ xem giữ hiệu ứng tại thời điểm xuất. Khi trình duyệt yêu cầu giảm chuyển động, hiệu ứng động được tạm ẩn.
