# Vạn Tượng Các — Wall Studio

Mở thư mục `hmla-mobile-fix` bằng VS Code Live Server hoặc chạy `python -m http.server 8000` trong thư mục đó. Mở `index.html` và dùng thanh **Thiết lập**, **Âm nhạc**, **Truyện**, **Giao diện** để chuyển mục ngay trong trang.

Để đăng trang, đặt `index.html`, các tệp JavaScript, `style.css`, `landscape.svg`, `cung-thien-binh.mp4`, `tam-du.mp4` và thư mục `vendor` ở gốc thư mục xuất bản GitHub Pages. Ảnh mặc định được nhúng trong `index.html`. Các đường dẫn tương đối hoạt động cả khi mở bằng Live Server và khi GitHub Pages phục vụ trang dưới đường dẫn của kho mã.

- **Thiết lập** — Chỉnh hồ sơ, ảnh và chủ đề. Bấm **Lưu wall** để xem kết quả trong tab **Giao diện**.
- **Tải ảnh** — Chọn ảnh tối đa 20 MB. Trang nhận JPG/JPEG/JFIF, PNG, WebP, GIF và AVIF, đồng thời chuyển HEIC/HEIF, BMP, ICO, SVG và TIFF mà trình duyệt đọc được sang định dạng phù hợp. Bộ đọc HEIC dùng [heic-to 1.6.7](https://github.com/hoppergee/heic-to) được đóng gói cùng trang.
- **Âm nhạc** — Tải tệp âm thanh hoặc video từ thiết bị, tối đa 50 MB. Ảnh đĩa tối đa 8 MB. Tìm theo tên bài hoặc nghệ sĩ trong kho và dùng **Thêm vào danh sách phát** để đưa bài lên Wall. Có thể gỡ bài khỏi danh sách phát và vẫn giữ bài trong kho.
- **Truyện** — Dùng ô **Tìm truyện** để lọc kho theo tên hoặc thể loại. Bấm **Tạo bộ truyện** để thêm ảnh bìa, mô tả, tag và giao diện đọc. Mở bộ truyện, bấm **Viết chương**, rồi chọn **Lưu bản nháp** hoặc **Đăng chương**.
- **Giao diện** — Phát nhạc và đọc truyện ngay trên Wall. Kho truyện hiện hai bộ đầu tiên và có nút **Xem thêm truyện** khi có nhiều hơn.
- **Dữ liệu** — Mỗi lần tải trang sẽ dùng hồ sơ, nhạc và truyện đi kèm `index.html`. Thao tác của khách chỉ có hiệu lực trong trang đang mở.
- **Hiệu ứng** — Chọn tuyết, cánh hoa, ánh sáng, đom đóm hoặc mưa trong **Thiết lập**. Hiệu ứng ảnh bìa tạm dừng khi cuộn qua ảnh. Khi cuộn, nội dung hiện lúc vào vùng đọc và có thể hiện lại sau khi cuộn lên. Với chế độ giảm chuyển động, nội dung vẫn hiện theo cuộn, mỗi mục xuất hiện ngay khi tới vùng đọc.
