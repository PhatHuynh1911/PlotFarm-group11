# Bàn giao demo PlotFarm — 13/11/2026

## Hoàn thiện code ngày 04/12/2026

- Lint FE sạch (không lỗi/cảnh báo); 60 test React và build production đạt. Xóa code không dùng, tách toast, sửa hooks và request ước tính sản lượng cũ; chuyển tab User không tải lại toàn bộ dữ liệu. Sửa reset mật khẩu quay về đăng nhập.
- 6 test bảo mật BE đạt; 148 kiểm tra API đạt trên database QA được khởi tạo mới từ schema/seed/migration. Đã kiểm tra đăng nhập Admin seed, nâng cấp mật khẩu sang bcrypt và dọn toàn bộ database QA.
- Bổ sung kiểm tra tài khoản hiện tại cho JWT, chặn token khi tài khoản khóa/xóa/đổi vai trò; bỏ khóa JWT công khai/mock token. Upload chung cần đăng nhập và kiểm tra extension/MIME; thêm throttle xác thực, CORS allowlist và cấu hình production bắt buộc.
- Production dùng thanh toán manual, không cho khách tự xác nhận; chưa tích hợp ngân hàng. Quên mật khẩu production báo chưa cấu hình dịch vụ gửi mã. Các phần còn lại và phạm vi review nằm trong [rà soát code](code-review.md); lệnh cài đặt/kiểm tra đã cập nhật tại README.

## Cập nhật ngày 04/12/2026

- Chạy lại 141 kiểm tra API SQL Server: đăng nhập/phân quyền, thuê/QR/thanh toán mô phỏng, phân công, nhật ký, thu hoạch/giao nhận, hủy, gia hạn và vụ mới đều đạt. Dữ liệu QA của lần chạy đã dọn.
- Kiểm tra camera trong Chrome headless riêng, dùng tài khoản QA và API thật của local ở 360/390/768 × 844 cho User/Farmer/Admin. Cả 9 tổ hợp không tràn ngang; User không có ô sửa liên kết, Farmer/Admin có form lưu. Đã xem ảnh chụp các màn camera; đây là mô phỏng viewport trong Chrome, không phải thiết bị điện thoại thật.
- Sửa hướng dẫn khôi phục lỗi camera: Farmer/Admin dùng nút “Lưu camera”, User gửi hỗ trợ; bỏ hướng dẫn nút cũ “Kiểm tra liên kết”. Ô URL dùng cỡ chữ 16px, nút camera cao tối thiểu 44px. Sửa màu lỗi User bị CSS chung ghi đè, kiểm tra màu thực tế trong trình duyệt.
- 58 test React, build production đạt; lint còn 14 cảnh báo có sẵn. Bộ `FE/scripts/camera-browser-check.cjs` tạo ảnh chụp/report tạm và kiểm tra tràn ngang, quyền sửa trên UI, kích thước nút và màu lỗi.
- Người dùng xác nhận chưa có URL camera thật. Kiểm tra browser dùng URL local cố ý trả lỗi, không xác nhận phát trực tiếp. Khi có camera, cần kiểm tra định dạng, phát thực tế và kết nối lại trước demo.

## Cập nhật ngày 01/12/2026

- Camera đã lưu vào bảng `CameraODat` hiện có, không cần migration. Farmer sửa liên kết cho ô có hợp đồng hiệu lực và phân công đã chấp nhận; User chỉ đọc camera ô đang thuê còn hạn; Admin quản lý camera trong màn sửa ô đất. Cả hai API đọc và API lưu đều yêu cầu đăng nhập, không trả IP/RTSP nội bộ và không tạo link mô phỏng khi chưa cấu hình.
- Farmer/User/Admin dùng chung trình phát và thông báo lỗi, timeout, offline/thử lại. Lưu cấu hình không được coi là xác nhận thiết bị online. Định dạng phát phụ thuộc hỗ trợ video của trình duyệt, chưa có bộ chuyển đổi RTSP/HLS.
- 141 kiểm tra API trên SQL Server đạt; dữ liệu QA đã dọn. 57 test React đạt (lưu/tải lại, đọc không có form sửa, lỗi API/thử lại, lưu thất bại giữ dữ liệu). Build production đạt; lint còn 14 cảnh báo cũ.
- Đã bổ sung CSS form co giãn cho màn hẹp, chưa xác nhận trực quan camera trên điện thoại trong phiên này. Chưa có URL camera thật nên chưa xác nhận phát thực tế. Các kết quả Chrome ở mục cũ là lịch sử, không phải kiểm tra giao diện camera mới.

## Cập nhật ngày 25/11/2026

- Mục 4: bản nháp camera Farmer có xem trước, kiểm tra URL HTTP/HTTPS, báo lỗi tải video, mất mạng và quá thời gian chờ 15 giây. Có nút thử lại; khi mạng trở lại sẽ kết nối lại phần xem trước.
- 55 test React đạt, gồm 5 test mới cho URL sai, lỗi media/thử lại, timeout, offline/online và sửa liên kết trên màn Farmer. Build production đạt; lint còn 14 cảnh báo có sẵn.
- Kiểm tra mới dùng sự kiện media trong jsdom, chưa xác nhận bằng camera thật. Chưa lưu cấu hình vào database hoặc nối camera sang màn User. Không chạy lại kiểm tra API trong lần sửa frontend này.

## Cập nhật ngày 23/11/2026

Đã xem các tab sau trong Chrome ở viewport 1440 × 844, gồm cuộn trang/thanh điều hướng để truy cập nội dung. Đây là kiểm tra bố cục với dữ liệu đang có, không phải kiểm tra mọi tổ hợp thao tác/trạng thái của từng bảng.

| Vai trò | Tab đã mở và xem |
| --- | --- |
| User | Khu vườn, tìm/lọc đất, nhật ký có dữ liệu, camera, hỗ trợ/lịch sử chăm sóc và khiếu nại có ảnh, thu hoạch, giao dịch, hồ sơ |
| Farmer | Ô đất, form/lịch sử nhật ký, yêu cầu có ảnh, camera, thu hoạch chờ khách phản hồi, hồ sơ |
| Admin | Tổng quan, người dùng, ô đất, phân công, đơn thuê, chăm sóc/khiếu nại/tư vấn, thanh toán/gia hạn, hồ sơ; mở/đóng xem lớn ảnh khiếu nại |

- 123 kiểm tra API với SQL Server thật và 50 test React đạt. Test bổ sung xác nhận trạng thái đang tải rồi mất mạng vẫn giữ menu và thông báo tiếng Việt cho cả ba vai trò. Đây là kiểm tra trạng thái trong jsdom; không ghi nhận mọi trạng thái lỗi là đã xem trực quan trong Chrome.
- Build production đạt; lint không lỗi, còn 14 cảnh báo có sẵn. Các tài khoản seed Admin/Farmer/User ở mục dưới đã được kiểm tra đăng nhập lại đúng role hôm nay.
- Sửa chữ tối trên nền xanh của phần ảnh khiếu nại và tiêu đề giao dịch bị chìm trên nền sáng. Lịch sử giao dịch chuyển sang bố cục khối, đã xem lại trên Chrome.
- Sửa ảnh nhật ký Farmer bị mất khỏi UI sau tải lại: đọc `danh_sach_hinh_anh` bên cạnh trường cũ; test xác nhận ảnh hiển thị và được giữ khi chỉnh sửa. Chrome đã xác nhận lại phần tử ảnh trong lịch sử.
- Camera User trước đây chỉ là khung minh họa với nhãn LIVE/mã ô/giờ cố định và nút toàn màn hình không thực hiện mở. Nay hiển thị chưa kết nối, có nút sang hỗ trợ. Liên kết camera Farmer cũng chỉ là bản nháp trong bộ nhớ màn hình, tải lại sẽ mất; đã làm rõ bằng nhãn và thông báo. Chưa tích hợp camera trực tiếp hay lưu cấu hình camera vào backend, không demo như luồng đang phát thật.
- Ảnh hỗ trợ được kiểm tra qua upload API và viewer User/Farmer/Admin. Chọn tệp Windows vẫn chưa được xác nhận; người dùng đã chọn bỏ qua bước này ở phiên trước. Không đánh dấu upload bằng hộp thoại Windows là đạt.
- PR #49 được kiểm tra đang mở dạng draft, chưa merge và không xung đột. Giữ draft để người review xác nhận bước chọn tệp thủ công và giới hạn camera trước khi chốt demo.

Kịch bản trình bày: đăng nhập User → thuê/QR/thanh toán mô phỏng → Admin phân công → Farmer ghi nhật ký → gửi/xử lý hỗ trợ kèm ảnh → thu hoạch/nhận hàng/bàn giao → gia hạn hoặc chọn vụ mới. Dùng tài khoản QA khi thay đổi dữ liệu, nhập `done` ở terminal QA để dọn sau demo. Với camera, chỉ trình bày trạng thái chưa kết nối và hướng dẫn hỗ trợ.

## Cập nhật ngày 20/11/2026

- Chạy lại 123 kiểm tra API với SQL Server thật: đạt. Sau sửa lỗi, 45 test React đạt; build production thành công; lint không lỗi, còn 14 cảnh báo có sẵn.
- Chrome 1440 × 844: gia hạn một tháng, xem QR và xác nhận thanh toán mô phỏng thành công; thời hạn tăng từ 365 lên 395 ngày. Chọn cây vụ mới thành công, hợp đồng chuyển về chờ canh tác.
- Hủy đơn QA chưa thanh toán qua hộp xác nhận: thành công, UI báo đã hủy và ô đất đã được giải phóng. Chỉ dùng dữ liệu QA tạo trong phiên.
- Kiểm tra form hỗ trợ/chọn ảnh và nhật ký User ở 1440px. Hộp chọn ảnh Windows vẫn không có định danh điều khiển hợp lệ; người dùng chọn Cancel và yêu cầu bỏ qua chọn ảnh. Upload vẫn đạt qua API và React, chưa đánh dấu kiểm tra chọn tệp Windows thành công.
- Sửa ảnh dự phòng thẻ ô đất bị lặp nhiều hàng: ảnh hiện phủ khung một lần, đã xác nhận bằng Chrome.
- Sửa mã nhật ký mới: dùng `ma_nhat_ky` từ API thay cho `Date.now()`, giúp chỉnh sửa/xóa ngay sau tạo gọi đúng bản ghi. Test hồi quy xác nhận tạo rồi sửa gọi đúng `/journals/777`.
- Có thể tạo dữ liệu cho các bước UI còn lại bằng `node scripts/demo-smoke.cjs --with-db --ui --ui-harvest --ui-review`: ô A chờ thu hoạch, B chưa thanh toán để hủy, C đã bàn giao để chọn vụ mới/gia hạn. Mật khẩu QA ngẫu nhiên; nhập `done` để dọn.
- PR #49 được kiểm tra: đang mở dạng draft, chưa merge, không có xung đột tại thời điểm kiểm tra. Chưa xác nhận từng tab/trạng thái của cả ba role ở 1440px.

## Cập nhật ngày 17/11/2026

- Chạy lại 123 kiểm tra API với SQL Server thật: đạt; dữ liệu QA đã được script dọn.
- Sau sửa lỗi: 44 test React đạt, build production thành công; lint không lỗi, còn 14 cảnh báo có sẵn.
- Chrome ở viewport 1440 × 844: đã xem trang nhận thu hoạch User, dashboard/thu hoạch Farmer, tổng quan/bảng hợp đồng Admin. Chưa kiểm tra từng tab của cả ba vai trò ở kích thước này.
- User chọn nhận tại nông trại → Farmer bấm bàn giao: thành công trên UI, nút chuyển sang “Đã bàn giao”, số ô đang canh tác và chờ thu hoạch về 0.
- Sửa thông báo User sau khi chọn cách nhận: hiện chờ Farmer đóng gói/bàn giao; không còn nhắc chọn cách nhận lần nữa. Khi đã bàn giao, hiện thông tin đã bàn giao.
- Tắt BE và tải lại Admin: trang/menu vẫn hiển thị. Phát hiện lỗi mạng tiếng Anh; đã chuyển Admin sang bộ xử lý API chung để hiện tiếng Việt, xử lý phản hồi JSON lỗi và giữ đúng header multipart. Khởi động lại BE, tải lại trang thành công.
- Bổ sung tùy chọn `--ui --ui-harvest` cho script QA: tạo hợp đồng demo đã thanh toán/phân công/sẵn sàng thu hoạch để thử nhận hàng và bàn giao; nhập `done` vẫn dọn toàn bộ dữ liệu QA.
- Upload ảnh tiếp tục đạt qua API và React; hộp chọn tệp Windows chưa được xác nhận thủ công. Hủy/gia hạn/vụ mới đạt qua API, chưa kiểm tra lại đầy đủ bằng thao tác UI.

Các kết quả ở phần bên dưới ghi nhận phiên 13/11, không thay thế cho phạm vi kiểm tra ngày 17/11 nêu trên.

## Khởi động

1. Cài Node.js 20.19+ hoặc 22.12+, SQL Server và database `PlotFarmDB`.
2. Trong `BE`, sao chép `.env.example` thành `.env`, điền kết nối SQL Server, chạy `npm install` và `npm start`.
3. Trong `FE`, chạy `npm install` và `npm run dev`. Mở `http://localhost:5173`; API mặc định ở cổng 5000.
4. Chỉ với database mới: chạy `schema.sql`, sau đó `seed.sql` bằng UTF-8. Không chạy lại các script khởi tạo trên dữ liệu đang sử dụng.
5. Database cũ: xem `migrations/20261023_feature_compat.sql`, `20261110_support_images.sql`. BE cũng bổ sung các cột tương thích khi khởi động. Migration `20261112_repair_service_demo_unicode.sql` chỉ sửa nội dung demo lỗi khi khớp điều kiện bảo vệ.

Không đưa `.env`, token hoặc dữ liệu upload riêng vào Git. QR/thanh toán hiện mô phỏng xác nhận, không có callback ngân hàng; không chuyển tiền thật trong demo.

## Kịch bản

Tài khoản seed đã đăng nhập kiểm tra thành công trên database local: Admin `admin.test@plotfarm.vn` / `Admin123!`; Farmer `farmer@plotfarm.vn` / `12345`; User `customer@plotfarm.vn` / `12345`. Đây là tài khoản demo, không dùng cho triển khai thật.

User thuê đất → xem QR/xác nhận thanh toán demo → Admin phân công → Farmer tiếp nhận, xác nhận gieo trồng, ghi nhật ký → Farmer báo sẵn sàng thu hoạch → User chọn cách nhận → Farmer bàn giao. Sau đó kiểm tra gia hạn/thanh toán, chọn vụ mới và đơn chưa thanh toán có thể hủy.

Để có dữ liệu độc lập, chạy trong `BE`:

```powershell
node scripts/demo-smoke.cjs --with-db --ui
```

Terminal in ba tài khoản QA và mật khẩu ngẫu nhiên cho lần chạy. Giữ terminal mở, nhập `done` khi kết thúc để dọn tài khoản, hợp đồng, ô đất và ảnh QA. Không đổi ngày canh tác của hợp đồng thật để thử thu hoạch.

## Kết quả đã xác nhận

- Backend đã restart với code mới; 123 kiểm tra API cùng SQL Server thật đạt, gồm đổi mật khẩu ba role, quyền truy cập, Unicode, ảnh hỗ trợ, hai vụ liên tiếp, gia hạn và hủy đơn.
- 41 test React đạt; build production thành công; lint không có lỗi, còn 14 cảnh báo có sẵn.
- Chrome thực tế: User thuê đất, QR/thanh toán, Admin phân công, Farmer tiếp nhận/ghi nhật ký/báo thu hoạch, User chọn nhận tại nông trại đều thành công.
- Đã xem form/menu điện thoại 360/390px và bảng/form tablet 768px. Bảng Admin cuộn trong khung. Chưa xác nhận đầy đủ mọi trang ở 1440px.
- Upload được kiểm tra qua API và React. Chưa hoàn tất thao tác chọn tệp bằng Windows do công cụ không điều khiển được hộp chọn ảnh; người dùng đã đóng hộp thoại để tiếp tục.
- Bước bàn giao cuối, hủy, gia hạn và vụ mới đã đạt qua API; chưa kiểm tra lại tất cả các bước này bằng thao tác UI trong phiên này.

## Các sửa lỗi trong đợt này

- Tìm ô đất theo mã/tên hiển thị, bỏ khoảng trắng đầu/cuối từ khóa.
- Farmer nhận phân công xong tự tải lại ô đất, không cần refresh trình duyệt.
- Vụ mới vẫn hiện cho Farmer khi hợp đồng còn bản ghi bàn giao của vụ trước.
- Tải dữ liệu/gieo trồng thành công không giữ thông báo lỗi cũ.

Lỗi dấu tiếng Việt trước đây nằm trong dữ liệu yêu cầu chăm sóc số 2, không phải font CSS. Kiểm thử gửi/lưu/đọc Unicode hiện đạt. Nếu database ở máy khác còn dữ liệu cũ, dùng migration sửa có điều kiện nêu trên.

## Chạy lại kiểm tra

```powershell
cd BE
node scripts/demo-smoke.cjs --with-db
```

Trong terminal khác:

```powershell
cd FE
npm test
npm run build
npm run lint
```

Chỉ chạy smoke test trên database phát triển. Script tạo dữ liệu QA riêng và dọn trong `finally`.
