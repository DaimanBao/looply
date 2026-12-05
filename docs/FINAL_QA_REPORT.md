# Looply Đồ án 1 — QA cuối và đánh giá sẵn sàng bàn giao

## Tóm tắt điều hành

Nhánh `qa/final-mvp-validation` xuất phát từ `2fcf8c2ff8f80ed36098ff775e29c8682284f432` trên `develop`, đã chứa bản tối ưu PR #34. Phạm vi QA gồm 96 yêu cầu chức năng của 7 module, Angular, Express, PostgreSQL, Redis, Socket.IO, local storage, các worker và pipeline kiểm thử. Ma trận ghi 81 VERIFIED, 14 PARTIALLY VERIFIED và 1 FAILED trong phạm vi nêu dưới.

**PARTIAL**. Các điều kiện hoàn tất nằm ở phần khuyến nghị. Bằng chứng lần này phân biệt kết quả chạy lại, phần đã xem mã nguồn, các luồng phụ thuộc provider và CI cần chạy sau tích hợp.

## Môi trường phát triển và kiểm thử

- Windows x64, Node.js 24.22.2, npm 11.19.1, Chrome 159.0.8154.59. Giải nén `git archive 2fcf8c2` vào thư mục tạm, cài `npm ci` ở hai package bằng lockfile và đồng bộ riêng các file của đợt QA. Checkout kiểm thử thiếu `backend/.env` theo chủ đích. Không sao chép cấu hình thật hoặc generated client từ workspace.
- PostgreSQL 17.11 trên hai container riêng. Trước migrate, xác minh `SELECT current_database()` là `looply_test`, container đầu bắt đầu với 0 bảng. Cả hai áp dụng đủ 7 migration. Dùng Redis 7.4.12 riêng, xác minh `PING` và database thực qua `CLIENT INFO`. Backend integration dùng DB Redis 15, browser dùng DB 14, kiểm tra runtime dùng DB 13. Storage local và staging ở thư mục riêng của fixture. SMS/email giả cho các luồng kiểm thử.
- Sau khi chạy, các cổng browser/API/inspector của harness đều đã đóng. Ba container dùng cho QA được dừng và tự xóa. PostgreSQL và Redis development đang chạy trước đó vẫn healthy. Bản sao QA chứa log và ảnh tổng hợp còn ở `%TEMP%/looply-final-qa-ab441a51112c41d6ac15a072c9a99be3` vì cơ chế bảo vệ của môi trường từ chối thao tác xóa đệ quy.
- Gói video upstream có `LICENSE.txt`. Giữ nguyên upstream build GPL và metadata đi kèm. Kiểm chứng Linux provision chạy trên container Node x64, trình duyệt chạy trên Chrome Windows.
- Điều kiện và lệnh chuẩn tại [Local Test Guide](testing/LOCAL_TEST_GUIDE.md), [Backend README](../backend/README.md), [Database README](database/README.md) và [Frontend README](../frontend/README.md). Dùng `TEST_DATABASE_URL` và `TEST_REDIS_URL` trong process kiểm thử, không thực hiện migration, seed hoặc cleanup trên dữ liệu development/production hiện hữu.

## LR-07, LR-08 và LR-16

| Finding | Bằng chứng và nguyên nhân | Thay đổi | Kiểm chứng và giới hạn |
| --- | --- | --- | --- |
| LR-07 · FFmpeg/FFprobe | Lỗi 404 của release ngày là lịch sử. Release cuối tháng đang dùng có hai digest upstream trùng pin. Lượt cài Windows sạch tải và giải nén qua SHA-256 rồi gặp `ETIMEDOUT` lần chạy `ffmpeg -version` với deadline 5 giây. | Giữ release và hai SHA-256 đã duyệt. Tính hash archive theo stream trước extraction, giữ kiểm tra version cả hai binary. Cho bước kiểm tra binary vừa giải nén trên Windows tối đa 30 giây với lỗi ghi rõ tool. Không đổi timeout Media runtime. [Provisioner](../scripts/setup-video-tools.mjs) | Provision sạch Windows thành công ở đường dẫn có khoảng trắng và `#`, kiểm tra Node đọc đúng hai path và version. Provision Linux x64 thật trên `node:24-bookworm` thành công. [Nguồn FFmpeg](https://ffmpeg.org/download.html) · [Retention upstream](https://github.com/FFmpeg-Builds/FFmpeg-Builds#release-retention-policy). Release có hạn lưu, vẫn cần cập nhật pin được chủ dự án phê duyệt khi upstream bỏ artifact. |
| LR-08 · Chrome smoke | Gate trước đây chỉ chạy unit/integration, typecheck và build. Browser harness yêu cầu file `.env` và ghi đè process bằng nội dung file, nên chạy từ CI sạch không tái sử dụng được cấu hình job. | Thêm bốn kịch bản smoke tuần tự vào Backend CI, dùng lại services, migrations, Prisma Client và video binaries. Dùng Chrome có sẵn trên runner, chờ API qua Angular proxy và CDP. Một assertion fail trả exit code khác 0; artifact giới hạn ở báo cáo và ảnh tổng hợp. Bộ đầy đủ giữ riêng. [Workflow](../.github/workflows/backend-ci.yml) · [Entrypoint](../frontend/e2e/run.cjs) | Hai ca regression nạp môi trường và `actionlint` đạt. Kết quả Chrome local ở bảng bên dưới. GitHub Actions cho thay đổi này chưa chạy. |
| LR-16 · Cấu hình video và hướng dẫn | Báo cáo trước ghi nhận video 503 khi path mới đi cùng pin cũ. Provision xuất đúng ba biến, nhưng harness gán `.env` sau khi process đã có path/version. Hướng dẫn local từng có path tuyệt đối và nhiều biến thể của cùng lệnh. | Thứ tự ưu tiên thống nhất là biến process, bộ ba biến trong `video.env`, sau đó mặc định local. `.env` là tùy chọn với harness. Dùng `npm run dev`, `npm test`, `npm run test:integration` và một entrypoint Chrome có tùy chọn smoke. [Browser env](../frontend/e2e/environment.cjs) · [Backend scripts](../backend/package.json) | Test hồi quy kiểm tra giữ nguyên lựa chọn Redis và nạp path/version cùng bộ khi `.env` cũ, cùng trường hợp CI thiếu hẳn `.env`. Cấu hình triển khai riêng vẫn cần cung cấp ba biến video cùng một build. |

## Ma trận truy vết yêu cầu

Nguồn là [checklist 96 mã](requirements/FUNCTIONAL_REQUIREMENTS.md), quy tắc từng [module](requirements/modules/) và [OpenAPI](api/openapi.json). **VERIFIED** áp dụng trong môi trường QA đã mô tả. **PARTIALLY VERIFIED** có bằng chứng cục bộ nhưng thiếu một phần đường chạy, provider hoặc tiêu chí nghiệm thu. **FAILED** là sai khác được đối chiếu với code hoặc hành vi. **NOT RUN** là chưa thực thi và **NOT APPLICABLE** dành cho phạm vi ngoài Đồ án 1.

### Auth

Triển khai tại [Backend Auth](../backend/src/modules/auth/) và [Frontend Auth](../frontend/src/app/features/auth/). Bằng chứng [auth-security](../backend/tests/integration/auth-security.test.ts), [account-management](../backend/tests/integration/account-management.test.ts), [session service](../frontend/src/app/core/auth/session.service.spec.ts) và [Chrome Auth/User](../frontend/e2e/auth-user.cjs).

| Mã · yêu cầu | Kiểm chứng | Kết quả và giới hạn |
| --- | --- | --- |
| AUTH-001 · Đăng ký nội bộ | HTTP xác minh trước tạo User, form đăng ký và tự đăng nhập | PARTIALLY VERIFIED · Fake SMS |
| AUTH-002 · OTP đăng ký | Hạn dùng, cooldown, số lần sai, one-use đồng thời | PARTIALLY VERIFIED · Fake SMS |
| AUTH-003 · Username/password | Form đăng nhập thật, password sai, username độc lập email | VERIFIED |
| AUTH-004 · Phone/OTP | HTTP đăng nhập qua liên hệ đã xác minh và giới hạn thử | PARTIALLY VERIFIED · Fake SMS |
| AUTH-005 · Google login | Account-management, verifier chữ ký/claims và chống tự merge | PARTIALLY VERIFIED · Thiếu UI Google và live OAuth |
| AUTH-006 · Tạo phiên | Cookie private, server session, nhiều phiên | VERIFIED |
| AUTH-007 · Làm mới phiên | Reload Chrome, multi-tab, rotation đồng thời, replay/revoke | VERIFIED |
| AUTH-008 · Đăng xuất | Thu hồi cookie/authority, tab khác bị chặn | VERIFIED |
| AUTH-009 · OTP đổi phone | Challenge gắn đúng số mới, action và phiên | PARTIALLY VERIFIED · Fake SMS |
| AUTH-010 · OTP email | Ownership đồng thời, proof và form xác minh | PARTIALLY VERIFIED · Fake email |
| AUTH-011 · Xác thực request | Request REST, token/phiên bị thu hồi, guard và socket | VERIFIED |
| AUTH-012 · Đổi mật khẩu | Proof theo thao tác, thu hồi phiên khác, form và kiểm tra breach | VERIFIED · Không đo khả dụng HIBP dài hạn |
| AUTH-013 · Khôi phục mật khẩu | Chỉ verified contact, response chống dò, thu hồi mọi phiên | PARTIALLY VERIFIED · Fake provider |
| AUTH-014 · Liên kết Google | Proof, provider sub và chống liên kết tự động theo email | PARTIALLY VERIFIED · Thiếu UI Google và live OAuth |
| AUTH-015 · Re-authentication | Password, phone, Google verifier, proof hết hạn và chỉ dùng một lần | PARTIALLY VERIFIED · Google/SMS thật chưa nghiệm thu |
| AUTH-016 · Quản lý phiên | Danh sách phiên của mình, cấm revoke phiên khác, Browser Security | VERIFIED |

### User

Triển khai tại [Backend User](../backend/src/modules/user/) và [Frontend User](../frontend/src/app/features/user/). Bằng chứng [account-management](../backend/tests/integration/account-management.test.ts), [account-deletion](../backend/tests/integration/account-deletion.test.ts), [province-catalog](../backend/tests/integration/province-catalog.test.ts), [public profile](../frontend/src/app/features/user/pages/public-profile.page.spec.ts) và Chrome Auth/User.

| Mã · yêu cầu | Kiểm chứng | Kết quả và giới hạn |
| --- | --- | --- |
| USER-001 · Hồ sơ cá nhân | API owner, cache theo danh tính, truy cập sau khôi phục phiên | VERIFIED |
| USER-002 · Hồ sơ người khác | Public profile và quyền quan hệ, đối chiếu template và route Listing theo user | FAILED · Trang Profile thiếu danh sách Listing công khai theo yêu cầu; API Listing riêng đã có |
| USER-003 · Sửa hồ sơ | Tên, giới thiệu, tỉnh và chỉ chủ được sửa; Chrome nhắc bổ sung tỉnh | VERIFIED |
| USER-004 · Cập nhật avatar | HTTP ảnh thật, Blob URL, thay thế và ownership | VERIFIED · Storage local |
| USER-005 · Xóa avatar | Avatar mặc định, chỉ cleanup asset đã tách | VERIFIED |
| USER-006 · Follow | Form/HTTP, idempotency, self/race với Block | VERIFIED |
| USER-007 · Unfollow | Browser xác nhận và API idempotent | VERIFIED |
| USER-008 · Followers | Số lượng, điều hướng hồ sơ và REST keyset | VERIFIED |
| USER-009 · Following | Số lượng, điều hướng hồ sơ và REST keyset | VERIFIED |
| USER-010 · Block | Ẩn Profile/Listing và chặn gửi Chat hai chiều, giữ lịch sử | VERIFIED |
| USER-011 · Unblock | Chỉ người chặn được bỏ, Follow không tự quay lại | VERIFIED |
| USER-012 · Danh sách đã chặn | Route riêng và phân trang, xác nhận bỏ chặn | VERIFIED |
| USER-013 · Thêm/đổi email | OTP và re-auth trên form, cập nhật atomic | PARTIALLY VERIFIED · Fake email |
| USER-014 · Đổi số điện thoại | Challenge theo số mới và proof | PARTIALLY VERIFIED · Fake SMS |
| USER-015 · Đổi username | Lần đầu/cooldown 30 ngày, race, browser lỗi cooldown | VERIFIED |
| USER-016 · Xóa/hủy tài khoản | Worker retry, tombstone, storage cleanup, Chat giữ lịch sử | PARTIALLY VERIFIED · Backup/restore độc lập chưa triển khai |
| USER-017 · Danh mục tỉnh/thành | Seed idempotent 34 đơn vị, mã hợp lệ/hết hiệu lực, form tỉnh | VERIFIED |

### Listing

Triển khai tại [Backend Listing](../backend/src/modules/listing/) và [Frontend Listing](../frontend/src/app/features/listing/). Đối chiếu [listing-crud](../backend/tests/integration/listing-crud.test.ts), [listing-discovery](../backend/tests/integration/listing-discovery.test.ts), [chat-module](../backend/tests/integration/chat-module.test.ts) và Chrome [Discovery](../frontend/e2e/listing.cjs), [Management](../frontend/e2e/listing-management.cjs), [Follow](../frontend/e2e/listing-follow.cjs).

| Mã · yêu cầu | Kiểm chứng | Kết quả và giới hạn |
| --- | --- | --- |
| LISTING-001 · Tạo | SALE, RENT, EXCHANGE ở API; ảnh/video atomically attached qua Chrome | VERIFIED · Browser tạo SALE |
| LISTING-002 · Sửa | Version, xác nhận khi đã có Chat, outbox và rollback | VERIFIED |
| LISTING-003 · Xóa | Xác nhận, xóa mềm, không hiện public | VERIFIED |
| LISTING-004 · Quản lý bài mình | My Listings empty, tạo/sửa, cursor scope owner | VERIFIED |
| LISTING-005 · Danh sách công khai | Guest, Block và vòng đời | VERIFIED |
| LISTING-006 · Chi tiết | Detail/gallery/owner/đi đến Chat với quyền hiện tại | VERIFIED |
| LISTING-007 · Ẩn | Owner/version, HIDDEN guest bị từ chối | VERIFIED |
| LISTING-008 · Hiện lại | Confirmation, reopen và cycle mới qua Chat | VERIFIED |
| LISTING-009 · Trạng thái giao dịch | Accept đồng thời; SALE/EXCHANGE ẩn và RENT vẫn ACTIVE | VERIFIED |
| LISTING-010 · Follow Listing | Guest/self restrictions và nút Follow thật | VERIFIED |
| LISTING-011 · Unfollow Listing | UI/REST đồng bộ và idempotency | VERIFIED |
| LISTING-012 · Bài đã theo dõi | Danh sách ACTIVE theo tài khoản, cursor/empty state | VERIFIED |
| LISTING-013 · Tìm kiếm | Tìm tiếng Việt có/không dấu trên Chrome | VERIFIED |
| LISTING-014 · Gợi ý | Debounce, response cũ và gợi ý nhận từ API | VERIFIED |
| LISTING-015 · Lọc | Tỉnh, loại, thời gian, đơn vị thuê/giá; tổ hợp bị từ chối | VERIFIED |
| LISTING-016 · Sắp xếp | Thứ tự thời gian/giá và không trộn đơn vị không so sánh được | VERIFIED |
| LISTING-017 · Gần bạn | Chọn tỉnh trên UI và scope backend | VERIFIED |
| LISTING-018 · Toàn quốc | Seed/cursor cho thứ tự lặp lại và không trùng | VERIFIED |
| LISTING-019 · Infinite scroll | Cuộn và lấy 12→14, kiểm tra unique ID | VERIFIED |

### Media

Triển khai tại [Backend Media](../backend/src/modules/media/) và [Frontend Media](../frontend/src/app/features/media/). Đối chiếu [listing-video](../backend/tests/integration/listing-video.test.ts), [media-lifecycle](../backend/tests/integration/media-lifecycle.test.ts), [media-draft](../frontend/src/app/features/media/state/media-draft.spec.ts) và Chrome Discovery/Management.

| Mã · yêu cầu | Kiểm chứng | Kết quả và giới hạn |
| --- | --- | --- |
| MEDIA-001 · Tải ảnh | JPEG/PNG/WebP, số lượng, 10 MiB và MIME thực | VERIFIED · Local storage |
| MEDIA-002 · Tải video | Decode MP4/WebM thật, concurrency, quá giới hạn; Chrome MP4 | PARTIALLY VERIFIED · Chưa chạy WebM hoặc tệp sát 100 MiB qua Chrome |
| MEDIA-003 · Xóa | Giữ ≥1 ảnh, detach nguyên tử, cleanup tệp hết tham chiếu | VERIFIED |
| MEDIA-004 · Thay thế | Rollback, dữ liệu cũ còn khi lỗi, khóa với cleanup | VERIFIED |
| MEDIA-005 · Xem trước | Preview Blob ảnh/video, bỏ/hủy draft và cover | VERIFIED |
| MEDIA-006 · Xem | Thumbnail, ảnh Detail, video có controls và MP4 playback | VERIFIED trong Chrome, chưa kiểm tra live S3 |
| MEDIA-007 · Chọn cover | Ảnh bất kỳ, fallback khi bỏ cover, độc lập thứ tự | VERIFIED |
| MEDIA-008 · Sắp xếp | Editor đổi thứ tự và server persist manifest | VERIFIED |
| MEDIA-009 · Kiểm tra | Byte/MIME/size/duration thực, từ chối giả mạo, Range hợp lệ | VERIFIED |
| MEDIA-010 · Xử lý lỗi | Trạng thái upload, retry/cancel, TTL cleanup và timeout | PARTIALLY VERIFIED · UI hiển thị các trạng thái tải, chưa có phần trăm byte; xem cách nghiệm thu cần chủ dự án xác nhận nếu yêu cầu con số |

### Chat

Triển khai tại [Backend Chat](../backend/src/modules/chat/) và [Frontend Chat](../frontend/src/app/features/chat/). Đối chiếu [chat-module](../backend/tests/integration/chat-module.test.ts), [chat-realtime](../backend/tests/integration/chat-realtime.test.ts), [Chrome Chat](../frontend/e2e/chat.cjs) và [Chat UI](../frontend/e2e/chat-ui.cjs).

| Mã · yêu cầu | Kiểm chứng | Kết quả và giới hạn |
| --- | --- | --- |
| CHAT-001 · Hội thoại Listing | Guest đi login, tạo duy nhất theo cặp Listing/người liên hệ | VERIFIED |
| CHAT-002 · Hội thoại tự do | API, phân quyền, trường hợp Block | VERIFIED |
| CHAT-003 · Danh sách hội thoại | Inbox, keyset, đếm unread với cursor bằng timestamp | VERIFIED |
| CHAT-004 · Xem hội thoại | Participant gate, tài khoản lạ bị từ chối và Chrome reload | VERIFIED |
| CHAT-005 · Xóa hội thoại | Ẩn theo người tham gia và giao dịch đang mở | VERIFIED |
| CHAT-006 · Gửi tin | Text/ảnh, field validation, idempotency và draft | VERIFIED |
| CHAT-007 · Nhận tin | Hai browser, Socket.IO auth, reconnect và resync | VERIFIED · Một Backend instance |
| CHAT-008 · Trạng thái tin | Gửi/nhận/đã đọc, unread cursor và tài khoản hiện hành | VERIFIED |
| CHAT-009 · Lịch sử | Keyset, thứ tự tie-break và ảnh private | VERIFIED |
| CHAT-010 · Giá niêm yết | Card trong hội thoại Listing và lưu snapshot | VERIFIED |
| CHAT-011 · Đề xuất giá mới | Validate giá/loại, API và xác nhận trên Chrome | VERIFIED |
| CHAT-012 · Chấp nhận | Atomic Listing/cycle, concurrent accepts, notification | VERIFIED |
| CHAT-013 · Từ chối | HTTP authorizer/state transition và outbox | VERIFIED |
| CHAT-014 · Lịch sử đề xuất | Status, snapshot và cuộn tới card trước trang hiện tại | VERIFIED |
| CHAT-015 · Phân nhóm Inbox | Listing và tự do, quyền/Block, danh sách responsive | VERIFIED |
| CHAT-016 · Card Listing | Snapshot lịch sử và cập nhật ẩn/hiện; ảnh private | VERIFIED |
| CHAT-017 · Thông báo | Presence suppress khi đang xem; thông báo khi rời, grouping | VERIFIED |

### Notification

Triển khai tại [Backend Notification](../backend/src/modules/notification/) và [Frontend Notification](../frontend/src/app/features/notification/). Đối chiếu [notification-module](../backend/tests/integration/notification-module.test.ts), [notification state](../frontend/src/app/features/notification/state/notification.state.spec.ts), Listing CRUD và [Chrome Notification](../frontend/e2e/notification.cjs).

| Mã · yêu cầu | Kiểm chứng | Kết quả và giới hạn |
| --- | --- | --- |
| NOTI-001 · Tin nhắn | Grouping, recipient-only, không preview, realtime | VERIFIED |
| NOTI-002 · Chỉnh sửa Listing | Outbox, chỉ người có Conversation đủ quyền | VERIFIED |
| NOTI-003 · Giao dịch | Tạo và xử lý đề xuất, notification sau commit | VERIFIED |
| NOTI-004 · Danh sách | Keyset ổn định, scope tài khoản, chỉ giữ dữ liệu hiện hành | VERIFIED |
| NOTI-005 · Chưa đọc | Badge realtime, reconnect, tăng/giảm sau thao tác | VERIFIED |
| NOTI-006 · Toast | Toast mới, dismiss không đổi unread, timer qua unit test | VERIFIED |
| NOTI-007 · Điều hướng | Mở đúng Message/card, lịch sử nhiều trang, đích mất quyền | VERIFIED |
| NOTI-008 · Đọc từng mục | Mark read, cập nhật badge và ranh giới ownership | VERIFIED |
| NOTI-009 · Đọc tất cả | `asOf` và event đến sau giữ unread; Chrome thao tác | VERIFIED |
| NOTI-010 · Xóa | Xác nhận/xóa mềm cá nhân; lịch sử Chat giữ nguyên | VERIFIED |

### Reminder

Triển khai tại [Backend Reminder](../backend/src/modules/reminder/) và [Frontend Reminder](../frontend/src/app/features/reminder/). Đối chiếu [reminder-module](../backend/tests/integration/reminder-module.test.ts), [redis-recovery](../backend/tests/integration/redis-recovery.test.ts) và [Chrome Reminder](../frontend/e2e/reminder.cjs).

| Mã · yêu cầu | Kiểm chứng | Kết quả và giới hạn |
| --- | --- | --- |
| REM-001 · Kiểm tra hồ sơ | Tính từ nguồn dữ liệu hiện tại, không tiêu thụ presentation | VERIFIED |
| REM-002 · Nhắc số điện thoại | Phone null/chưa verified và đường dẫn đến form | VERIFIED |
| REM-003 · Nhắc email | Chưa verified và biến mất sau fake email OTP | VERIFIED · Provider thật thuộc Auth/User |
| REM-004 · Nhắc địa điểm | Province thiếu, control focus và lưu qua User API | VERIFIED |
| REM-005 · Hiển thị | Chỉ sau login, tối đa một lần/phiên và hai tab chung phiên | VERIFIED |
| REM-006 · Bỏ qua | “Để sau”, reload và không lặp trong cùng phiên | VERIFIED |
| REM-007 · Điều hướng | Form đúng loại OTP, focus tỉnh và thay đổi hồ sơ | VERIFIED |

Admin đầy đủ, thanh toán, Java/Spring Boot, Web Push và triển khai phân tán là **NOT APPLICABLE** trong QA Đồ án 1. [Phạm vi dự án](PROJECT_OVERVIEW.md)

## QA chức năng và xuyên module

- Auth và User. Chạy từ đăng nhập/khôi phục phiên đến hồ sơ cá nhân, xác minh liên hệ, bổ sung tỉnh, phiên mới và đổi tài khoản. Kịch bản Reminder kiểm tra nhận một lượt trình bày trên phiên giữa hai tab và hồ sơ đủ không nhận thông báo thừa. Integration bao phủ OTP, tài khoản ở trạng thái hạn chế, xóa/hủy xóa, thu hồi phiên và giữ lịch sử Chat.
- Listing và Media. Kiểm tra tìm kiếm không dấu, Nearby/National, cursor và cuộn tiếp. Chrome tải MP4 và ảnh thật, gắn asset vào Listing và phát bằng controls. HTTP integration kiểm tra thêm WebM, Range, object lỗi, private delivery, Block, trạng thái Listing và thu hồi tham chiếu. Browser Management đi qua tạo, sửa, ẩn, hiện, xóa.
- Chat và Notification. Smoke gửi tin từ Listing, người nhận thấy badge/toast realtime, mở đúng tin, đang xem thì không tạo MESSAGE mới. Inbox còn hiển thị sau khôi phục phiên. Bộ đầy đủ kiểm tra cuộn, draft, disconnect/429, proposal và điều hướng History. Integration kiểm tra phản hồi khi Listing đổi visibility, Block/Unblock, sự kiện có thứ tự, race, retry, idempotency và outbox receipt.
- Redis/worker. [Redis recovery](../backend/tests/integration/redis-recovery.test.ts) mô phỏng đứt kết nối qua proxy loopback tới Redis riêng. [Notification worker](../backend/tests/integration/notification-module.test.ts), [Media cleanup](../backend/tests/integration/media-lifecycle.test.ts) và [Account deletion](../backend/tests/integration/account-deletion.test.ts) kiểm tra retry, fence, log có ngữ cảnh và không hoàn tất giả.

## QA bảo mật

Các test bám hành vi HTTP và quyền tài nguyên. Kiểm tra cookie HttpOnly/SameSite, Origin/CORS và chống CSRF tại refresh/logout, access-token bị thu hồi, replay khi hai refresh chạy cùng lúc, OTP TTL/one-use/rate limit/re-auth, input ngoài schema, Socket.IO handshake và participant gate, private Media, từ chối payload hỏng, DTO sạch và log không có OTP, đường dẫn storage hay nội dung tin nhắn. Redis mất kết nối giữ hành vi fail closed cho thao tác phụ thuộc Redis và phục hồi khi kết nối lại. [Core API](../backend/tests/api/) · [Auth security](../backend/tests/integration/auth-security.test.ts) · [Chat realtime](../backend/tests/integration/chat-realtime.test.ts) · [Video integration](../backend/tests/integration/listing-video.test.ts)

Chạy `npm audit --json` và `npm audit --omit=dev --json` từ từng package. Registry trả dữ liệu đầy đủ; exit code 1 do các advisory còn mở. Bốn số bằng mục “sau sửa” trong [báo cáo LR-17](RELIABILITY_SECURITY_REPORT.md#lr-17--kết-quả-audit-dependency).

| Graph | Kết quả audit hiện tại |
| --- | --- |
| Backend đầy đủ | 6 high |
| Backend `--omit=dev` | 3 high |
| Frontend đầy đủ | 4 high, 10 moderate |
| Frontend `--omit=dev` | 3 high |

Audit tính theo package bị ảnh hưởng, gồm package cha, nên số dòng không phải số advisory gốc. So sánh danh sách mã cho thấy chưa có critical hoặc advisory runtime mới. Nhánh Effect của Prisma giữ cùng đánh giá `Schema.TemplateLiteral` không thấy trên đường request của Looply, và `ws` còn trong Node test/client graph trong khi bản build web dùng WebSocket của browser. Các advisory `tar`, `glob` và `minimatch` thuộc tooling, giữ giới hạn đã ghi ở LR-17. Không chạy `npm audit fix` hay override dependency. [Effect GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) · [ws GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)

## QA UI/UX

Đã xem ảnh do Chrome chụp của Discovery, Detail/MP4, editor có bản nháp, hồ sơ/Reminder và Notification ở 1440 và 390 CSS px, cùng Inbox/Conversation ở 1440, 900 và 390 CSS px. Kiểm tra độ rộng trang, video trong gallery, composer trong viewport, điều hướng guest/đã đăng nhập, nhãn form và thông báo tiếng Việt. Các kịch bản kiểm tra empty state, Listing không khả dụng, trạng thái nút khi upload, lỗi OTP và xác nhận tác vụ. Chat và Notification có kiểm tra scrolling, draft, badge/toast, điều hướng đúng tin/card và trạng thái bị từ chối khi đổi tài khoản.

Kiểm tra bàn phím trên Chrome xác nhận Enter gửi tin nhắn, Shift+Enter xuống dòng và giữ bản nháp, và thao tác từ Reminder đưa focus tới trường tỉnh. Kiểm tra cơ bản thêm label của trường nhập và thông báo status/alert. Screen reader, WCAG đầy đủ, thiết bị di động thật, Safari và Firefox là **NOT RUN**.

## Sổ lỗi

| Mức | Phát hiện, nguyên nhân | Xử lý và kiểm chứng |
| --- | --- | --- |
| P2 · LR-07 | Windows provision sạch dừng ở `ffmpeg -version` với 5 giây, sau khi archive hợp lệ. | Phân biệt lỗi khởi chạy executable, nới giới hạn riêng ở bước provision Windows. Tải sạch và kiểm tra được hai binary Windows/Linux; runtime giữ deadline cũ. |
| P2 · LR-08/LR-16 | CI sạch thiếu `backend/.env`; khi có file, harness trước đây lại ưu tiên nhầm pin và Redis từ file local. | Hai regression cấu hình, một đường chạy smoke dùng trực tiếp biến CI và full browser chạy lại trên môi trường cô lập. |
| P2 · USER-002 | Public Profile không render danh sách Listing công khai dù contract đã có endpoint per-user. | Ghi nhận sai khác còn tồn tại. Chủ dự án chốt việc hoàn tất riêng hay giới hạn phạm vi demo. |
| P2 · AUTH-005/014/015 | Có backend Google và verifier test; chưa có UI đăng nhập/liên kết Google và lần xác minh live. | Giữ kết quả partial trong ma trận. Cần quyết định về điều kiện nghiệm thu provider và phần UI còn thiếu. |
| P2 · Hồi quy cleanup Media | Lượt full đầu chỉ quan sát 1/9 account jobs đã xử lý trong poll kiểm thử LR-09. Ca Media vẫn ghi retry lần đầu. Lượt targeted trên test DB sau đó thực thi đúng assertion mà không sửa test. | Full suite chạy lại đạt 597/597. Chưa xác định được nguyên nhân của sai khác ban đầu. Lượt đầu có phép thử startup/shutdown ngắn dùng cùng PostgreSQL, còn lượt lặp để PostgreSQL đó dành riêng cho suite. Không có bằng chứng worker tranh chấp job. Giữ nguyên assertion, deadline, thứ tự worker và retry policy. |
| P2 · Điều hướng CDP Auth/User | Sau login tài khoản đang chờ xóa, luồng mở `/account/edit` được guard đưa về đúng URL đang hiển thị. Điều kiện chỉ kiểm tra URL và nội dung nên có thể khớp tài liệu cũ, khiến thao tác checkbox xảy ra lúc document mới chưa sẵn sàng. Lượt full dừng với `Browser evaluation failed`. | Điều kiện chờ kiểm tra document mới, guard đã chuyển về đúng trang và checkbox của thao tác hủy đã render. Giữ assertion về quyền và thao tác hủy xóa. Lượt Auth/User sau sửa thoát 0 và đạt 28/28. |
| P3 · LR-16 | Hướng dẫn trỏ path cá nhân, bước khởi tạo volume chưa rõ, Tech Stack và một số mô tả CI/Media còn giữ trạng thái cũ. | Đồng bộ tài liệu sở hữu, không sửa kết quả lịch sử. |

## Hồi quy cuối

| Kiểm tra | Lệnh chính | Kết quả |
| --- | --- | --- |
| Cài sạch | `npm ci` ở Backend và Frontend | PASS sau khi cả hai lệnh hoàn tất |
| Backend unit | `npm test` | PASS · 168 ca, 25 file |
| Core API | `npm run test:api` | PASS · 23 ca, 1 file |
| Backend PostgreSQL/Redis | `npm run test:integration` | PASS lượt lặp · 597/597, 35 file, 313,68 giây. Lượt đầu FAIL 596/597, 478,29 giây vì ca cleanup nêu trên. |
| Cleanup Media nhắm đích | `npm run test:integration -- media-lifecycle.test.ts -t "gives expired assets"` | PASS · Ca thất bại ban đầu chạy lại với cùng assertion, không tính thêm test unique |
| Angular unit/component | `npm test -- --watch=false` | PASS · 156 ca, 45 file |
| Browser environment | `node --test e2e/environment.test.cjs` | PASS · 2 ca |
| Chrome smoke | `npm run test:e2e -- --smoke` | PASS · 19 nhóm, gồm một kiểm tra Inbox riêng của smoke |
| Chrome đầy đủ, tổng hợp theo harness | `npm run test:e2e` và chạy lại `node e2e/auth-user.cjs` | PASS theo phạm vi · 74 nhóm duy nhất. Lượt full đầu dừng sau 66 nhóm vì lỗi CDP. Sáu harness không đổi đã đạt 46 nhóm. Sau sửa, Auth/User chạy lại trọn 28/28, các harness không bị ảnh hưởng giữ kết quả cũ. |
| Type check Backend | `npm run typecheck`, `npm exec -- tsc --project tests/tsconfig.json` | PASS |
| Type check Frontend | `npm exec -- ngc --project tsconfig.app.json --noEmit`, `npm exec -- tsc --project tsconfig.spec.json --noEmit` | PASS |
| Production build | Backend `npm run build`; Frontend `npm run build -- --configuration production` | PASS |
| Prisma và setup | `prisma validate`, `prisma generate`, `prisma migrate deploy --config prisma7.config.ts`; provision video Windows/Linux | PASS · 7 migration trên database test mới |
| Runtime | Entrypoint Express thật với TypeScript loader, health loopback rồi chạy nhánh shutdown và kiểm tra port đã đóng | PASS · Tài nguyên test riêng, signal được phát trong tiến trình để kiểm tra cùng handler trên Windows |
| Compose và workflow | `docker compose --env-file .env.example config --quiet`; `actionlint` trên cả hai workflow | PASS · Sau khi sửa ShellCheck SC2155 do gán trực tiếp trong `export` |
| Định dạng và truy vết | Prettier cho file CJS/MJS đã đổi, `git diff --check`, đối chiếu mã yêu cầu và link Markdown | PASS · 96 mã duy nhất |
| GitHub Actions của nhánh QA | Chờ commit do chủ dự án tạo | NOT RUN |

Trong lượt đầu có một số lệnh compile/CLI được gọi khi `npm ci` còn chạy, dẫn đến thiếu shim `vitest`/`prisma` hoặc module/types Angular. Cài sạch kết thúc mã 0, sau đó lặp lại compile, kiểm thử và build. npm cảnh báo một số package cài qua lifecycle script chưa có allowlist cục bộ, và `node-domexception` deprecated. Không thay allowlist, lockfile hoặc dependency. Lượt lặp không tính vào tổng unique tests.

Vite/Vitest hiện tải file cấu hình TypeScript viết kiểu ESM trong package Backend CommonJS. Cảnh báo nhắm tới config loader mặc định ở major tương lai, loader hiện tại tiếp tục chạy. Giữ nguyên config để tránh đổi cơ chế ngoài phạm vi QA. Dùng `NODE_OPTIONS=--trace-deprecation` ghi nhận cảnh báo pg tại `PgTransaction.queryRaw → performIO → Client.query` trong Prisma adapter/runtime. Chưa xác định được thay đổi nhỏ ở app để loại bỏ cảnh báo mà giữ đúng semantics của adapter. Cần đánh giá khi đổi major pg/Prisma hoặc thay loader.

## Tài liệu cập nhật

[README gốc](../README.md) bổ sung đường dẫn chuẩn cho cài đặt, database, OpenAPI và QA. [Backend README](../backend/README.md), [env mẫu](../backend/.env.example), [Database README](database/README.md) và [Local Test Guide](testing/LOCAL_TEST_GUIDE.md) thống nhất trình tự cài/chạy, migration, provision và lệnh test. [Frontend README](../frontend/README.md), [CI](workflows/CI.md) và [Tech Stack](TECH_STACK.md) mô tả đúng CDP, smoke gate, raw upload và các dependency đang dùng. [Checklist](requirements/FUNCTIONAL_REQUIREMENTS.md) đính chính trạng thái Notification consumer và giữ nguyên các ô nghiệm thu. Không có VS Code task được track trong checkout.

## Rà soát kỹ thuật

| Quy tắc | Đối chiếu diff |
| --- | --- |
| RULE-01 · Đơn giản | Tái dùng harness, CI job và services. Một lệnh Chrome, thêm tùy chọn smoke. |
| RULE-02 · Rõ ràng | Node script đặt tên theo trách nhiệm, comment tiếng Việt, lỗi có bước cần kiểm tra, format theo công cụ repo. |
| RULE-03 · Kiến trúc | Express Modular Monolith và Angular feature-based giữ nguyên ranh giới. QA nằm ở scripts, tests, workflow và tài liệu. |
| RULE-04 · Dữ liệu/nghiệp vụ | Không đổi OpenAPI, schema, migration, index, vòng đời, transaction hoặc thứ tự lock. |
| RULE-05 · Bảo mật | Checksum trước extract, verify version, `looply_test` guard, Redis test nonzero, không dùng secret production, artifact ít dữ liệu. |
| RULE-06 · Kiểm thử | Chạy unit, integration thật, Chrome smoke và full, giữ assertion negative/retry/concurrency, không retry tự động. |
| RULE-07 · Nợ kỹ thuật | Xử lý lỗi đã xác minh, giữ các pin đã duyệt, ghi rõ giới hạn phụ thuộc và vận hành. |

## Giới hạn và nợ kỹ thuật

- LR-13: backup/restore, nguồn trạng thái xóa độc lập và thử khôi phục vẫn để sau. Lifecycle xóa trên dữ liệu đang hoạt động có test, restore production là **NOT RUN**.
- LR-14: một process Backend được kiểm tra. Production proxy/cookie/TLS, quota real, topology và tải/p95 chưa nghiệm thu. Không sử dụng kết quả tối ưu số truy vấn để suy khả năng chịu tải production.
- LR-17: giữ advisory đã phân loại. Runtime S3/R2, SMS/email gateway và Google OAuth thật chưa được nghiệm thu. Full Auth/User có đường kiểm tra mật khẩu HIBP cho dữ liệu tổng hợp riêng.
- Media WebM có backend regression. Phát WebM và tải tệp sát giới hạn trên trình duyệt, Safari/Firefox và mobile vật lý **NOT RUN**.
- GitHub Actions trên commit QA vẫn là điều kiện tích hợp. Hai workflow đạt trước đó ở PR #34 thuộc mã nền, không bao phủ gate mới.

## Checklist sẵn sàng

| Mục | Đánh giá |
| --- | --- |
| Yêu cầu đã duyệt | 96 mã có truy vết; còn sai khác Profile và các luồng provider chưa đủ bằng chứng |
| Chức năng và bảo mật | Có hồi quy trên cả bảy module; scope live provider và production còn mở |
| Reliability và tối ưu trước đó | Có kiểm tra Redis recovery, outbox retry và các ca fan-out/chat/media từ bản tối ưu |
| Tái lập | Checkout sạch, container test, migration, định dạng và build kiểm tra được |
| CI | Cấu hình và smoke local đạt; cần xác nhận Actions đúng commit |
| Tài liệu và demo | Tài liệu mô tả đường chạy hiện tại; demo học thuật dùng fixture/fake provider đã ghi rõ |
| Bàn giao học thuật | Cần chủ dự án xác nhận phần phạm vi chưa đủ và CI cuối |

## Khuyến nghị

**CONDITIONALLY READY FOR OWNER REVIEW AND INTEGRATION.** Điều kiện là toàn bộ CI đạt trên commit tích hợp. Nếu nghiệm thu lấy đủ các yêu cầu đã duyệt, cần hoàn tất Listing trên Public Profile và chốt phần nghiệm thu Google, SMS/email thật cùng các giới hạn nêu trong ma trận. Nếu demo học thuật dùng tài khoản nội bộ và provider giả, ghi phạm vi đó vào biên bản bàn giao. Kết quả QA này chưa xác nhận sẵn sàng phát hành production.
