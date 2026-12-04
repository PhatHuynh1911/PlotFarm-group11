# Rà soát code ngày 04/12/2026

Đợt này tập trung vào các cảnh báo React, ranh giới xác thực, upload, thanh toán và khả năng khởi tạo database. Đây là rà soát và kiểm thử có phạm vi, không phải kết luận đã kiểm tra mọi lỗ hổng hoặc đã sẵn sàng vận hành công khai.

## Đã sửa

- Xóa component/import/biến không dùng; tách tiện ích toast khỏi component. Luồng ước tính sản lượng bỏ kết quả request cũ khi đổi đầu vào; tab User không làm tải lại toàn bộ dữ liệu. Quên mật khẩu quay về đăng nhập sau reset thành công.
- JWT không còn khóa mặc định công khai hoặc mock token. Chỉ chấp nhận HS256 và claims hợp lệ, kiểm tra tài khoản hiện tại ở DB cho từng request; tài khoản khóa/xóa/đổi vai trò không tiếp tục dùng token cũ. DB lỗi trả 503, không cấp quyền truy cập.
- Giới hạn số yêu cầu login/register/forgot/reset theo IP; kiểm tra kiểu/độ dài đầu vào đăng nhập/đăng ký. Mật khẩu seed dạng cũ được nâng cấp bcrypt sau khi đăng nhập đúng.
- Upload chung bắt buộc đăng nhập; kiểm tra đồng thời extension và MIME theo danh sách cho phép; có giới hạn 10MB. Response có `X-Content-Type-Options: nosniff`. Upload hỗ trợ tiếp tục dùng bộ kiểm tra riêng.
- CORS chỉ cho frontend đã cấu hình. Production yêu cầu khóa JWT, DB và ngân hàng rõ ràng; mặc định kết nối DB có mã hóa/xác minh chứng chỉ; khởi tạo DB lỗi thì không mở server dự phòng.
- Thanh toán tách demo/manual. Production không cho demo; API khách tự xác nhận trả 403 ở manual, UI ẩn nút demo và hướng dẫn chờ đối soát. Admin vẫn có thể xác nhận sau khi kiểm tra giao dịch thực tế.

## Bằng chứng kiểm tra

- 60 test React đạt; lint không lỗi/cảnh báo; production build đạt.
- 6 test bảo mật backend đạt: token sai/hết hạn, khóa/xóa/đổi quyền, DB lỗi, cấu hình production, chặn tự xác nhận manual và throttle.
- 148 kiểm tra API đạt trên database mới hoàn toàn sau schema/seed/migration; đăng nhập Admin seed được kiểm tra và mật khẩu chuyển sang bcrypt. Database QA và fixture đã dọn.
- Đã rà lại quyền ở routes chính; các test tích hợp bao phủ sai vai trò/chủ hợp đồng, camera, nhật ký và ảnh hỗ trợ. Kiểm tra trực quan responsive camera đã thực hiện ở đợt trước; đợt này không coi mọi màn UI là đã demo lại bằng tay.

## Còn cần trước vận hành thật

- Nhà cung cấp thanh toán/webhook, kiểm tra chữ ký, đối soát và chính sách xử lý giao dịch; hiện dùng Admin đối soát thủ công.
- Dịch vụ gửi mã email/SMS. Production không tạo yêu cầu quên mật khẩu khi chưa có kênh gửi mã.
- Chính sách truy cập file: `/uploads` vẫn công khai; chưa áp dụng private storage hoặc URL có thời hạn. Bộ upload chung kiểm tra extension/MIME, không thay thế quét nội dung tệp.
- Rate limit chia sẻ giữa nhiều instance, proxy/TLS, backup/restore, giám sát vận hành và rà soát bảo mật chuyên sâu theo môi trường triển khai.
- Camera thật và kiểm tra thiết bị điện thoại thật vẫn chưa có bằng chứng; người dùng chưa cung cấp URL camera.

Không đưa mật khẩu seed hoặc dữ liệu demo vào hệ thống phục vụ người dùng thật. Chỉ chạy schema/seed trên database mới; với dữ liệu hiện có dùng migration và bản sao lưu.
