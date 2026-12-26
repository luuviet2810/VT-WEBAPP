# VT AUTO Facebook Assistant — Phase 1

Tiện ích Chrome Manifest V3 cho Admin VT AUTO. Mỗi lần bấm **Đăng bài** ở Pre-Web → Đang hiển thị, Admin tạo nội dung từ dữ liệu public, gửi ảnh JPEG/PNG gốc (WebP chuyển JPEG) theo thứ tự website vào tiện ích. Tiện ích mở một tab Facebook riêng, ưu tiên đính kèm ảnh trước rồi dán nội dung theo từng dòng vào ô Tạo bài viết, tránh xem trước liên kết cạnh tranh với ảnh. Không tự bấm Đăng, không đọc cookie/mật khẩu/token Facebook hoặc VT AUTO, không truy cập danh sách tài khoản, không tự đăng hàng loạt. Dữ liệu bản nháp chỉ dùng cục bộ, xóa khi đóng tab/tiện ích hoặc hết hạn 15 phút (bản nháp đã gửi vẫn được Facebook xử lý độc lập). Không cần API Facebook.

## Cài đặt một lần trên Chrome Windows

1. Giải nén gói cài đặt (chỉ một lần, không phải mỗi bài đăng).
2. Trong Chrome mở `chrome://extensions/`.
3. Bật Chế độ dành cho nhà phát triển (Developer mode).
4. Chọn Tải tiện ích chưa đóng gói (Load unpacked), chọn đúng thư mục chứa `manifest.json`.
5. Khi nhánh tính năng đã được triển khai lên Admin, tải lại trang https://admin-vtauto.vercel.app/ để kết nối tiện ích.

Mặc định hỗ trợ Admin chính thức và localhost:5173 trong môi trường dev. Không cấp quyền cho các tên miền khác.

## Cập nhật từ phiên bản cũ

Giải nén gói v1.0.2 đè lên các tệp trong chính thư mục đang được Chrome/Cốc Cốc tải, sau đó mở trang tiện ích và bấm tải lại (Reload). Có thể tải thư mục mới thay cho thư mục cũ; tránh bật hai phiên bản cùng lúc. Đóng bản nháp lỗi cũ và bắt đầu bài mới.

## Dùng hằng ngày

- Vào Pre-Web → Đang hiển thị → bấm **Đăng bài** ở xe muốn đăng.
- Đợi chuẩn bị ảnh, Facebook mở tab riêng. Bản 1.0.2 mở được ô đăng bài có tên cá nhân hóa (ví dụ “Việt ơi, bạn đang nghĩ gì thế?”), tìm lại khi bấm thử lại, giữ sửa lỗi xuống dòng và ưu tiên ảnh từ bản 1.0.1. Nếu chưa đăng nhập, hãy đăng nhập trực tiếp trên Facebook. Nếu không tìm thấy đúng ô soạn bài, mở Tạo bài viết trên trang cá nhân, Fanpage hoặc nhóm bạn muốn trong tab đó và bấm **Điền bài / thử lại**.
- Kiểm tra nội dung, số ảnh và nơi đăng. Chờ Facebook xử lý ảnh rồi tự bấm Đăng.
- Nếu Facebook đổi giao diện, tiện ích dừng an toàn, không ghi đè bài viết có sẵn. Có nút Sao chép chữ và Tải từng ảnh (phương án dự phòng, không đóng ZIP bài viết).
- Nếu Chrome hỏi tải nhiều tệp khi dùng phương án dự phòng, cho phép tải theo nhu cầu. Không cần sử dụng nếu chèn ảnh trực tiếp hoạt động.
- Bản nháp có tối đa 100 ảnh, 20 MB/ảnh, 250 MB tổng, hết hạn sau 15 phút.

## Kiểm tra trước phát hành

- Chạy build Admin và Customer của repo.
- Fixture tích hợp Chromium: `node tests/facebook-assistant-extension.mjs` (cài Chromium Playwright trước, hoặc đặt CHROME_EXECUTABLE_PATH).
- Thử thật trên Chrome với một xe có 2+ ảnh: kiểm tra cả trang cá nhân và nơi đăng mong muốn. Dừng ở bản nháp, không đăng trong kiểm thử.
- Nếu ảnh R2 không cho tải qua CORS, cần xác minh cấu hình với quyền phù hợp; không thay đổi bucket tự động.
- Tiện ích phụ thuộc DOM Facebook, không phải tích hợp được Meta bảo đảm. Cần xác minh lại nếu Facebook đổi giao diện; không tự động gửi lại ảnh sau lần chèn chưa chắc chắn.
