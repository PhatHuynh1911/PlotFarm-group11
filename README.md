#  Eleven PlotFarm 

Nền tảng cho thuê ô đất canh tác trực tuyến, giúp kết nối người dùng có nhu cầu trồng trọt với không gian nông nghiệp số hóa.

## Giới thiệu dự án

PlotFarm là giải pháp công nghệ mang lại trải nghiệm làm nông nghiệp từ xa thông qua các tính năng cốt lõi:

-Cho thuê ô đất canh tác trực tuyến: Khách hàng có thể lựa chọn và thuê ô đất online để trồng cây theo nhu cầu.

-Quản lý và chăm sóc: Theo dõi quá trình gieo trồng, nhật ký canh tác, tiến độ chăm sóc theo từng giai đoạn và gửi yêu cầu chăm sóc ngay trên hệ thống.

-Giám sát trực tiếp: Xem trực tiếp ô đất thông qua hệ thống camera được lắp đặt tại khu vực canh tác.

-Thu hoạch sản phẩm: Nhận thành phẩm trực tiếp sau khi cây trồng đến kỳ thu hoạch.

## Tính năng chính

-Thuê đất trực tuyến: Xem danh sách, diện tích, vị trí và tiến hành thuê ô đất mong muốn.

-Nhật ký canh tác: Cập nhật thông tin chi tiết về tình trạng cây trồng và các giai đoạn phát triển.

-Camera: Farmer lưu liên kết HTTP/HTTPS theo ô được phân công; User xem camera ô đang thuê, Admin sửa camera khi chỉnh ô đất. Liên kết lưu trong SQL Server; trình phát báo lỗi, mất mạng hoặc quá thời gian chờ và có nút thử lại. Chưa xác nhận phát từ camera thật; định dạng video phải được trình duyệt hỗ trợ.

-Yêu cầu dịch vụ: Gửi yêu cầu hỗ trợ tưới nước, bón phân, phòng trừ sâu bệnh hoặc chăm sóc định kỳ cho nhà vườn.

## Công nghệ

- Frontend: React + Vite
- Backend: Node.js + SQL Sever

## Chạy dự án

### Yêu cầu

- Node.js 20.19+ hoặc 22.12+ (theo yêu cầu của Vite)
- SQL Server và database `PlotFarmDB`
- Với database mới, chạy `schema.sql` → `seed.sql` → `migrations/20261023_feature_compat.sql` → `migrations/20261110_support_images.sql` trong SSMS (UTF-8). `schema.sql` và `seed.sql` xóa dữ liệu cũ: chỉ dùng cho database demo mới hoặc sau khi đã sao lưu.

### Backend

```bash
cd BE
copy .env.example .env
npm ci
npm run dev
```

Backend chạy tại `http://localhost:5000` và Swagger UI tại `http://localhost:5000/api-docs`.

Điền thông tin SQL Server của máy vào `BE/.env`. Không commit file `.env` vì đây là cấu hình riêng của từng máy.

Nếu dùng database cũ, sao lưu rồi chạy các migration `20261023_feature_compat.sql` và `20261110_support_images.sql` trong SSMS sau khi chọn đúng database. Không chạy lại schema/seed trên dữ liệu đang dùng. Migration sửa Unicode ngày 12/11 chỉ dành cho dữ liệu demo lỗi đã mô tả trong tài liệu bàn giao.

### Frontend

```bash
cd FE
copy .env.example .env
npm ci
npm run dev
```

Mở `http://localhost:5173`. Nếu Backend không chạy cùng máy, tạo `FE/.env` với biến `VITE_API_URL`, ví dụ:

```env
VITE_API_URL=http://localhost:5000/api
```

## Tài khoản và luồng demo

Xem [hướng dẫn bàn giao và kết quả kiểm thử](docs/handover.md) trước buổi demo.

- Admin: `admin.test@plotfarm.vn` / `Admin123!`
- Farmer seed: `farmer@plotfarm.vn` / `12345`; User seed: `customer@plotfarm.vn` / `12345`. Chỉ dùng trên database demo; mật khẩu seed được nâng cấp sang bcrypt khi đăng nhập thành công.

Luồng nên demo: User thuê ô đất → quét VietQR → xác nhận thanh toán → Farmer nhận phân công/cập nhật nhật ký → User gửi yêu cầu chăm sóc → Farmer xử lý → Admin theo dõi hợp đồng, thanh toán và yêu cầu.

> Lưu ý: QR VietQR và nút “Tôi đã chuyển khoản thành công” hiện là luồng **mô phỏng**. Hệ thống ghi nhận thanh toán sau khi người dùng xác nhận; chưa tích hợp callback tự động từ cổng thanh toán/ngân hàng.

### Cấu hình vận hành

Local dùng `PAYMENT_MODE=demo`. Production bắt buộc `NODE_ENV=production`, `PAYMENT_MODE=manual`, `JWT_SECRET` ngẫu nhiên tối thiểu 32 ký tự, thông tin DB và bốn biến ngân hàng trong `BE/.env.example`. Có thể sinh khóa bằng `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` rồi lưu riêng vào môi trường chạy. Không commit khóa. Không có khóa cấu hình ở local thì khóa ngẫu nhiên theo tiến trình được dùng; restart sẽ yêu cầu đăng nhập lại.

Đặt `CORS_ORIGINS` theo địa chỉ frontend, `DB_ENCRYPT=true`, `DB_TRUST_SERVER_CERTIFICATE=false` khi SQL Server có chứng chỉ hợp lệ. Production dừng khởi động nếu thiếu cấu hình hoặc không khởi tạo được DB. Chế độ manual chỉ cho Admin đối soát/xác nhận; khách không tự kích hoạt hợp đồng. Chưa có webhook ngân hàng. Quên mật khẩu ở production tạm trả thông báo chưa cấu hình cho đến khi có dịch vụ gửi mã.

Xem [phạm vi rà soát và phần còn lại trước triển khai](docs/code-review.md). Bộ giới hạn xác thực hiện theo tiến trình/IP; triển khai nhiều instance cần kho lưu chung và cấu hình proxy phù hợp. Ảnh/video trong `/uploads` hiện vẫn là URL công khai; nếu chứa dữ liệu riêng tư cần bổ sung cơ chế truy cập riêng trước khi vận hành thật.

### Lệnh kiểm tra

- FE: `npm run lint`, `npm test`, `npm run build`.
- BE: `npm test` chạy test bảo mật không cần DB; `npm run test:integration` cần backend đang chạy và dùng fixture QA trong DB đã cấu hình.
- BE: `npm run test:clean-install` tạo database `PlotFarmQAInstall_<timestamp>` riêng, chạy schema/seed/migration, mở backend cổng tạm, kiểm tra seed và toàn bộ API, rồi xóa đúng database QA đó. Cần quyền tạo/xóa database; không chạy lại schema/seed trên `PlotFarmDB` hiện có.

## Kiểm thử nhanh

- Đơn chưa thanh toán có thể hủy; ô đất phải quay về trạng thái `trống`.
- Gia hạn chỉ cập nhật ngày kết thúc sau khi xác nhận thanh toán phiếu gia hạn.
- User không vào được `/admin` hoặc `/farmer`; Farmer không vào được `/admin`; hệ thống hiển thị trang 403.
- Giao diện User, Farmer và Admin hỗ trợ màn hình điện thoại; bảng Admin có thể vuốt ngang khi cần.

## Team thực hiện

 Eleven PlotFarm 
