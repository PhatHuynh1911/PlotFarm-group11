# Kiểm tra trước demo PlotFarm

## Hoàn thiện code ngày 04/12/2026

Lint FE không lỗi/cảnh báo; 60 test React, 6 test bảo mật BE, 148 kiểm tra API và build đạt. Database mới đã chạy schema → seed → migration, xác minh tài khoản Admin seed/nâng cấp bcrypt, rồi dọn sạch. Test bổ sung bao phủ token bị vô hiệu hóa, upload ẩn danh, dữ liệu đăng nhập sai kiểu, thanh toán manual, reset mật khẩu và chuyển tab không tải lại dữ liệu. Xem [rà soát code](code-review.md) cho giới hạn trước triển khai; không coi kết quả tự động là toàn bộ UI đã được demo lại bằng tay.

## Kết quả ngày 04/12/2026

141 kiểm tra API, 58 test React và build production đạt; lint còn 14 cảnh báo cũ. Camera User/Farmer/Admin đã kiểm tra trong Chrome riêng tại 360/390/768px: không tràn ngang, nút ít nhất 44px, quyền sửa và màu lỗi đúng. Sửa hướng dẫn lỗi theo vai trò và ô URL dễ dùng hơn. Dữ liệu QA đã dọn. Chưa kiểm tra thiết bị điện thoại hoặc camera thật; người dùng xác nhận chưa có URL.

Để lặp lại kiểm tra responsive: chạy `node scripts/demo-smoke.cjs --with-db --ui --ui-harvest` trong BE; giữ terminal đó mở. Trong terminal FE, đặt `QA_EMAIL_PREFIX` bằng tag QA in ra, `QA_PASSWORD` bằng mật khẩu QA, `QA_PLOT_ID` bằng ID ô và `QA_PLOT_CODE` bằng `${tag}A`. Chạy `node scripts/camera-browser-check.cjs`. Có thể đặt `CHROME_PATH` nếu Chrome ở vị trí khác. Script chỉ dùng tài khoản QA trên localhost và lưu ảnh/report trong thư mục tạm; nhập `done` ở terminal BE sau khi kiểm tra để dọn fixture. Không dùng tài khoản hoặc ô đất thật cho bộ kiểm tra này.

## Kết quả ngày 01/12/2026

141 kiểm tra API SQL Server, 57 test React và build production đạt; lint còn 14 cảnh báo cũ. Camera đã lưu SQL, Farmer sửa theo phân công đã chấp nhận, User đọc theo hợp đồng còn hiệu lực/còn hạn, Admin sửa tại màn ô đất. API yêu cầu đăng nhập, chặn sai quyền và không trả link mô phỏng hoặc thông tin IP/RTSP. Đã test lưu/đọc lại, URL sai, lỗi tải/lưu và thử lại. Cần xác nhận giao diện camera mới trên điện thoại và phát bằng camera thật trước demo. Xem [bàn giao](handover.md).

## Kết quả ngày 25/11/2026

Mục 4 camera: 55 test React và build đạt; lint còn 14 cảnh báo cũ. Đã kiểm tra tự động URL sai, lỗi media, thử lại, chờ quá lâu, mất mạng/có mạng lại và sửa liên kết nháp Farmer. Chưa kiểm tra camera thật; liên kết vẫn chỉ là bản nháp trên màn Farmer, chưa lưu database hoặc kết nối cho User. Chi tiết trong [bàn giao](handover.md).

## Kết quả ngày 23/11/2026

Đã mở các tab của cả ba vai trò trong Chrome 1440 × 844; phạm vi từng tab nằm trong [bàn giao](handover.md). 123 kiểm tra API, 50 test React và build đạt; lint còn 14 cảnh báo cũ. Test loading/mất mạng cho cả ba role đạt. Sửa màu chữ khiếu nại/giao dịch, ảnh nhật ký Farmer sau tải lại và trạng thái camera minh họa gây hiểu nhầm. Chọn tệp Windows chưa được xác nhận; PR #49 tiếp tục draft, không merge.

## Kết quả ngày 20/11/2026

123 kiểm tra API, 45 test React và build đạt. Đã hoàn tất hủy đơn, gia hạn/thanh toán mô phỏng, chọn vụ mới trên Chrome 1440px bằng dữ liệu QA. Sửa ảnh dự phòng bị lặp và mã nhật ký tạm làm lỗi chỉnh sửa ngay sau tạo. Hộp chọn tệp Windows được người dùng Cancel, bỏ qua bước chọn ảnh. Phạm vi chi tiết và mục chưa xác nhận nằm trong [bàn giao](handover.md).

## Kết quả ngày 17/11/2026

123 kiểm tra API và 44 test React đạt; build thành công, lint còn 14 cảnh báo có sẵn. Đã kiểm tra User chọn nhận hàng → Farmer bàn giao trên Chrome, xem các màn chính ở 1440px và kiểm tra Admin khi BE tắt/khởi động lại. Sửa thông báo chờ nhận thu hoạch và lỗi mạng Admin. Xem [bàn giao](handover.md) để biết phạm vi và các thao tác UI còn chưa xác nhận.

## Kết quả mới nhất ngày 13/11/2026

Xem [bàn giao](handover.md) để biết các bước đã kiểm tra thực tế và phần còn cần xác nhận. Đã chạy Chrome ở 360/390/768px; các ghi chú browser bị chặn bên dưới là lịch sử ngày 09–10/11. Kết quả mới: 123 kiểm tra API, 41 test React đạt, build thành công; lint còn 14 cảnh báo có sẵn.

## Sửa dữ liệu tiếng Việt ngày 12/11/2026

- Yêu cầu chăm sóc số 2 chứa ký tự `?` và U+FFFD ngay trong database; các cột là `NVARCHAR`, không phải lỗi font CSS.
- Migration `20261112_repair_service_demo_unicode.sql` sửa riêng ghi chú và phản hồi demo đó, chỉ khi nội dung cũ khớp chính xác. Chạy file bằng UTF-8 trên database cần sửa; chạy lại không thay đổi dữ liệu đã đúng.
- Kiểm thử tích hợp kiểm tra dấu tiếng Việt sau khi gửi/lưu/đọc ghi chú, phản hồi Farmer, khiếu nại và màn Admin.
- Khi test API bằng PowerShell, gửi body bằng `[System.Text.Encoding]::UTF8.GetBytes($jsonBody)` với `Content-Type: application/json; charset=utf-8`. Không dùng nội dung đã bị thay dấu thành `?` hoặc U+FFFD trong terminal.

## Cập nhật ngày 10/11/2026

- Đã bổ sung ảnh cho yêu cầu chăm sóc và khiếu nại: tối đa 3 ảnh, mỗi ảnh 5 MB, JPG/PNG/WEBP/GIF.
- Ảnh có xem trước, bỏ khỏi form và xem lớn trong lịch sử User, danh sách Farmer và màn yêu cầu Admin.
- API upload yêu cầu đăng nhập; kiểm tra MIME, phần mở rộng, chữ ký tệp và quyền sở hữu ảnh khi gửi yêu cầu.
- Migration `migrations/20261110_support_images.sql` chỉ thêm cột, không xóa dữ liệu. BE cũng tự bổ sung cột khi khởi động.
- Đã pass 119 kiểm tra API với SQL Server thật và 39 test React, gồm upload thất bại, giới hạn ảnh, gửi form kèm ảnh và rời tab trong khi đang tải ảnh.
- Chạy `node scripts/demo-smoke.cjs --with-db --ui` để tạo ba tài khoản và một ô đất QA cho kiểm tra thủ công. Nhập `done` vào terminal đó để dọn dữ liệu và ảnh của lần kiểm tra.

## Kết quả ngày 09/11/2026

- 91 kiểm tra HTTP API với SQL Server thật đã pass. Script tạo tài khoản và ô đất QA riêng, rồi xóa đúng dữ liệu của lần chạy trong `finally`.
- Đã kiểm tra quyền ba vai trò; thuê đất, thông tin VietQR, thanh toán mô phỏng, phân công, nhật ký, thu hoạch và giao nhận qua hai vụ liên tiếp.
- Đã kiểm tra đơn hủy không thể được kích hoạt lại, kể cả khi ô đất đã được người khác thuê; hợp đồng kết thúc không được thanh toán/gia hạn/chọn vụ mới.
- Thanh toán lặp/đồng thời không cộng phí gia hạn hai lần. Gia hạn tháng/ngày chỉ đổi thời hạn sau thanh toán; Admin duyệt gia hạn hoạt động.
- Khởi tạo database của BE không làm mất phân công hoặc đổi trạng thái vụ mới.
- Test React bao gồm đổi mật khẩu, ma trận Route Guard, phiên hết hạn/hỏng, API lỗi, ảnh hỏng, QR lỗi, toast, lỗi render và gửi yêu cầu chăm sóc bất đồng bộ.
- Build FE thành công. Lint còn 14 cảnh báo có sẵn; không có lỗi lint.

## Chạy lại

Khởi động BE với cấu hình SQL Server local trong `BE/.env`:

```powershell
cd BE
npm start
```

Trong terminal khác, chạy kiểm thử tích hợp (chỉ dùng database phát triển):

```powershell
cd BE
node scripts/demo-smoke.cjs --with-db
```

Script này cũng chạy lại hàm khởi tạo database như khi BE restart. Không chạy trên database production. Chỉ kiểm tra dữ liệu VietQR và thanh toán demo; không chuyển tiền qua ngân hàng.

Kiểm tra frontend:

```powershell
cd FE
npm test
npm run build
npm run lint
```

## Kiểm tra trực quan còn cần xác nhận

Đã rà soát CSS và sửa header cho ba vai trò, thanh điều hướng cuộn ngang, modal cuộn theo chiều cao màn hình, form hồ sơ và cỡ chữ input điện thoại. Test React chạy trong jsdom nên không xác nhận được bố cục, font và kích thước hiển thị thực tế.

Cần mở Chrome ở kích thước 360, 390, 768 và 1440px để xác nhận:

- Admin/User/Farmer: trang không bị cuộn ngang; mọi tab và menu tài khoản đều truy cập được. Bảng Admin được phép cuộn trong khung bảng.
- Modal thanh toán/gia hạn và form hồ sơ: xem được toàn bộ nội dung và nút thao tác.
- Ảnh lỗi có ảnh dự phòng; QR lỗi hiện thông báo. Toast không che nút đóng modal và văn bản tiếng Việt rõ ràng.
- Tắt BE rồi tải trang: thông báo lỗi và điều hướng vẫn hiển thị.

Tại thời điểm chạy test, browser connector báo `The browser access host is unavailable`; chưa xác nhận trực quan checklist này.

Ngày 10/11, thử lại native Chrome: cửa sổ đang thu nhỏ, API trả `window is minimized`; gọi mở lại ứng dụng vẫn không khôi phục được. Cần mở cửa sổ Chrome tại frontend đang chạy để tiếp tục kiểm tra trực quan.
