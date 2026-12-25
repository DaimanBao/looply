# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Người dùng phổ thông tại Việt Nam cần mua bán, trao đổi hoặc cho thuê đồ dùng cá nhân nhanh chóng theo khu vực/tỉnh thành, cùng với sinh viên và người trẻ ở trọ/đô thị tìm đồ dùng giá hợp lý hoặc cho thuê ngắn hạn.
- **Experience priority:** Ưu tiên trải nghiệm rõ ràng, dễ hiểu cho người dùng mới lần đầu đăng tin.
- **Situational roles:**
  - **Khách chưa đăng nhập:** Xem danh sách và chi tiết bài đăng công khai; không thực hiện tương tác cần tài khoản.
  - **Người dùng đã đăng nhập:** Đăng và quản lý bài, theo dõi bài đăng/người dùng, trò chuyện, tạo đề xuất giao dịch và quản lý hồ sơ. Vai trò người đăng và người quan tâm phụ thuộc vào từng ngữ cảnh bài đăng, không phải hai loại tài khoản tách biệt.

## Product Purpose

Looply là nền tảng web kết nối người muốn **bán (`SALE`), trao đổi (`EXCHANGE`) hoặc cho thuê (`RENT`)** đồ dùng với người có nhu cầu, giúp tập trung thông tin đồ dùng vốn đang phân tán và hỗ trợ người dùng khám phá, theo dõi, trò chuyện và thỏa thuận trực tiếp trong ngữ cảnh bài đăng.

Thành công của sản phẩm trong phạm vi Đồ án 1 là cung cấp các luồng chính chạy được, tích hợp thực tế giữa Frontend Angular và Backend Modular Monolith, dữ liệu nhất quán và dễ sử dụng cho người dùng mới.

## Positioning

- **Hỗ trợ trọn vẹn 3 hình thức giao dịch trong một luồng thống nhất:** Bán (`SALE`), Trao đổi (`EXCHANGE`) và Cho thuê (`RENT`) kèm cơ chế **đề xuất giao dịch (`Transaction Proposal`) ngay trong Chat** để hai bên thống nhất trạng thái trực tiếp theo ngữ cảnh bài đăng.
- **Khám phá theo địa phương kết hợp toàn quốc:** Feed **Gần bạn (Nearby)** chọn tỉnh/thành phố tường minh kết hợp feed **Toàn quốc (National)**, tìm kiếm tiếng Việt có/không dấu và bộ lọc theo loại hình, giá, đơn vị thuê — không cần trung gian thanh toán.

## Operating Context

- Người dùng truy cập qua trình duyệt web (client-rendered Angular SPA).
- Luồng sử dụng thực tế xoay quanh: duyệt feed công khai → tìm kiếm/lọc theo tỉnh thành & nhu cầu → xem chi tiết bài đăng (ảnh/video, thông tin người đăng) → theo dõi bài đăng hoặc nhắn tin thời gian thực (`Socket.IO`) → gửi/chấp nhận đề xuất giao dịch và tự thu xếp giao nhận ngoài đời thực.
- Nhắc bổ sung thông tin hồ sơ (`Reminder`) xuất hiện phù hợp theo phiên mà không gây cản trở thao tác chính.

## Capabilities and Constraints

- **Phạm vi Đồ án 1:** Chỉ bao gồm Auth, User, Listing, Media, Chat, Transaction Proposal, Notification và Reminder.
- **Ngoài phạm vi:** Không triển khai hệ thống Admin hoàn chỉnh (Đồ án 2), không xử lý thanh toán trực tuyến, không bảo đảm giao dịch tài chính hay dịch vụ vận chuyển/giao nhận ngoài đời thực.
- **Ràng buộc tích hợp chưa chốt nhà cung cấp:**
  - SMS OTP hiện dùng interface/adapter `SmsProvider` (môi trường dev/test dùng fake provider, chưa nghiệm thu nhà cung cấp SMS thật tại Việt Nam).
  - Object storage cho production ưu tiên S3-compatible (Cloudflare R2) nhưng chưa chốt tài khoản/bucket; dev/test dùng storage cục bộ.
- **Ràng buộc kỹ thuật hiện hữu:** Node.js 24, Express 5, TypeScript, Prisma 7, PostgreSQL 17, Redis 7.4, Socket.IO 4.8.1, Angular 21 (Standalone Components, SCSS, Signals, Reactive Forms, RxJS). Không thêm Tailwind, NgRx hay tách microservices.

## Brand Commitments

- **Tên sản phẩm:** Looply.
- **Ngôn ngữ giao diện:** 100% tiếng Việt.
- **Giọng văn (Voice):** Tự nhiên, rõ ràng, thực tế, dễ tiếp cận với người lần đầu đăng tin; không dùng lời hứa hẹn về thanh toán trực tuyến, bảo đảm giao dịch hay vận chuyển.

## Evidence on Hand

- Tài liệu đặc tả và yêu cầu nghiệp vụ trong `docs/PROJECT_OVERVIEW.md`, `docs/TECH_STACK.md`, `docs/requirements/FUNCTIONAL_REQUIREMENTS.md` và `docs/requirements/modules/*.md`.
- Mã nguồn ứng dụng web Angular 21 tại `frontend/` và Backend Express 5 tại `backend/`.
- **Giới hạn dữ liệu/chứng cứ:** Không có đánh giá khách hàng, số liệu vận hành thực tế hay chứng thực bên thứ ba; mọi giao diện và nội dung mẫu không được bịa đặt số liệu hoặc testimonial.

## Product Principles

1. **Rõ ràng cho người mới:** Giảm bớt rào cản cho người lần đầu đăng bài bán, trao đổi hoặc cho thuê thông qua nhãn, bước và phản hồi mạch lạc.
2. **Thỏa thuận minh bạch theo ngữ cảnh:** Mọi trao đổi và đề xuất giao dịch gắn chặt với bài đăng cụ thể, giữ nguyên sự thật rằng Looply kết nối hai bên chứ không làm trung gian thanh toán.
3. **Khám phá đúng nhu cầu địa phương:** Ưu tiên tìm kiếm tiếng Việt chính xác, lọc theo tỉnh/thành phố và phân tách rõ 3 hình thức giao dịch.
4. **Trung thực về phạm vi:** Giao diện và nội dung luôn phản ánh đúng năng lực thực tế của sản phẩm trong Đồ án 1, không thổi phồng hoặc giả lập cam kết ngoài phạm vi.
