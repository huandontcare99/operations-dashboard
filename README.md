# Operations Meeting Dashboard

Dashboard dạng slide 16:9, giao diện lấy từ file pptx (nền, logo, màu, biểu đồ), có chỗ nhập số liệu ngay trên trang.

## Cấu trúc thư mục

| File | Việc |
|---|---|
| `index.html` | Trang chính, giao diện |
| `app.js` | Toàn bộ chức năng (vẽ slide, chỉnh sửa, lưu) |
| `deck-default.js` | Bộ slide mẫu tháng 12-2026 |
| `config.js` | Nơi điền thông tin kết nối Supabase |
| `images/` | Nền, logo, ảnh lấy từ pptx |
| `setup.sql` | Tạo bảng dữ liệu trên Supabase (chạy một lần) |

## Cách dùng hằng ngày

1. Bấm **Chỉnh sửa** (thanh trên cùng). Mỗi slide hiện nút **✎ Sửa**.
2. Mở form: sửa số, chữ, thêm hàng/cột, thêm biểu đồ, bảng, ghi chú, hình ảnh.
   - Cột **%HT** (và các cột "tự tính") tự cập nhật, không cần nhập.
   - **Dán từ Excel**: copy vùng ô trong Excel (hàng đầu là tên cột, cột đầu là tên mục) rồi dán.
   - **Nhập file Excel**: chọn file xlsx như mấy file `ColumnClustered...`; các cột trùng tên (Budget, Actual, LM) được cập nhật.
3. Bấm **Lưu** (hoặc Ctrl+S).
4. Sang tháng mới: **+ Tháng mới** → tick "Sao chép từ tháng đang xem": Actual chuyển sang LM, Actual để trống, xóa comment.
5. **Trình chiếu**: toàn màn hình, phím ←/→ hoặc vuốt để chuyển slide.

## Chạy thử ngay (chưa cần Supabase)

Để nguyên `config.js` (hai giá trị trống): dữ liệu lưu trong trình duyệt của riêng bạn. Dùng để thử, không chia sẻ được.
Mở bằng một web server (ví dụ GitHub Pages hoặc `python -m http.server`), không mở trực tiếp bằng cách bấm đúp file.

## Dùng chung nhiều người và phân quyền (Supabase, miễn phí)

1. Vào supabase.com, tạo tài khoản và một project mới.
2. **Authentication → Users → Add user**: tạo tài khoản của BẠN trước (email + mật khẩu, tick Auto Confirm). Người đầu tiên tự thành **quản trị viên**.
3. **SQL Editor** → New query → dán nội dung `setup.sql` → Run.
4. **Project Settings → API**: copy **Project URL** và khóa **anon public**, dán vào `config.js`:
   ```js
   window.CONFIG = { SUPABASE_URL: 'https://xxxx.supabase.co', SUPABASE_ANON_KEY: 'eyJ...' };
   ```
5. Upload cả thư mục lên GitHub (Pages hoặc nơi khác).
6. Mở trang, đăng nhập. Thêm người khác: Supabase → Authentication → Users → Add user. Người đó xuất hiện trong **⋯ → Quản lý người dùng** với trạng thái "Chưa cấp quyền"; bạn chọn quyền rồi bấm Lưu.
   Nên tắt đăng ký tự do: Authentication → Sign In / Providers → tắt "Allow new users to sign up" (dù để bật, người lạ cũng chỉ ở trạng thái "Chưa cấp quyền" và không thấy gì).

### Các quyền

| Quyền | Làm được gì |
|---|---|
| Quản trị | Xem và sửa tất cả, tạo tháng mới, thêm/xóa/sắp xếp/nhân đôi slide, cấp quyền cho người khác |
| Biên tập | Xem tất cả, chỉ sửa các slide thuộc phần được giao (Phaco, Optical, Marketing, Hỗ trợ vận hành, Dịch vụ khách hàng, Tổng quan KD, từng phần của Plan) |
| Chỉ xem | Xem, trình chiếu, tải bản sao lưu |
| Chưa cấp quyền | Không thấy gì cho tới khi quản trị viên cấp quyền |

- Quyền được kiểm tra ngay trên máy chủ (trong `setup.sql`), nên gửi link cho người khác cũng không giúp họ sửa phần không được giao.
- Mỗi slide thuộc một "phần" (tag). Quản trị viên gán phần cho slide mới ngay trong form sửa ("Phần phụ trách"). Slide không gán phần chỉ quản trị viên sửa được.
- Khi hai người biên tập lưu cùng lúc ở hai phần khác nhau, hệ thống tự gộp, không ai ghi đè phần của người kia.
- Đổi mật khẩu: ⋯ → Đổi mật khẩu. Quên mật khẩu: quản trị viên đặt lại trong Supabase → Authentication → Users.

## Lưu ý

- Hình ảnh chèn thêm được nén còn ≤ 1400px và lưu trong dữ liệu; đừng chèn quá nhiều ảnh lớn.
- Số liệu ở slide Optical "%CR" (đường %Actual) giữ đúng như file pptx gốc (10%, 80%, 85%). Nếu muốn tự tính, đổi cột đó sang "Đường % tự tính" trong form.
- Font gốc của pptx (iCiel Graphit) không có trên web, đang dùng Be Vietnam Pro.
- Dữ liệu là nội bộ bệnh viện: nên để repo ở chế độ private nếu dùng GitHub (GitHub Pages cho repo private cần gói trả phí; khi đó có thể dùng Netlify hoặc Cloudflare Pages có mật khẩu).
