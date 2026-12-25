# Looply — Rà soát code độc lập sau refactoring

**27/11/2026 · Đồ án 1 · Trạng thái review PARTIAL · Đánh giá merge HOLD**

## 1. Tóm tắt điều hành

Refactoring giúp truy vết HTTP request, session recovery, Listing pagination và Chat mutation dễ hơn. Route ngắn hơn, controller nhận dữ liệu đã parse có kiểu và service trả kết quả transaction tường minh hơn. Backend và Frontend CI trên commit đích đều **PASS**, gồm migration trên PostgreSQL cách ly, Backend unit/API/integration, Angular unit/component, typecheck và build.

Vấn đề cần xử lý trước merge là recovery của Socket.IO khi refresh bị giới hạn và khả năng mất lượt cập nhật hội thoại đang mở khi event đến dồn. Hai vấn đề có thể làm dữ liệu Chat trên UI ngừng cập nhật dù REST vẫn có dữ liệu. Recovery với HTTP 429 là hệ quả của thay đổi sau baseline. Lỗi gộp invalidation đã có từ baseline. Phần Listing cũng có một đường kết thúc phân trang sớm khi trạng thái hiển thị đổi giữa hai truy vấn.

Hai rủi ro vận hành cần có điều kiện nghiệm thu riêng. Redis mất kết nối cần restart Backend để Auth hoạt động lại. CI đang dùng FFmpeg từ một daily release có chính sách lưu hữu hạn. Linux đã provision thành công trên lần CI được kiểm tra. Khả năng chạy lại CI về sau phụ thuộc thời gian tồn tại của asset upstream.

Review bao quát cả bảy module ở cấp luồng nghiệp vụ. Tất cả file trong inventory được đọc tự động để lập chỉ mục. Phần đọc thủ công tập trung vào các ranh giới và luồng có rủi ro. Chưa thẩm định từng nhánh của toàn bộ file, vì vậy trạng thái là **PARTIAL**. Mỗi kết luận bên dưới nêu mức tin cậy và bằng chứng cụ thể.

## 2. Snapshot và phạm vi

| Mục | Giá trị |
| --- | --- |
| Repository | [DaimanBao/looply](https://github.com/DaimanBao/looply) |
| Nhánh | `refactor/codebase-cleanup` |
| Target | [`a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592`](https://github.com/DaimanBao/looply/commit/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592) |
| Baseline | [`d2f64caf769efd0612ef26012370b2176484ebc2`](https://github.com/DaimanBao/looply/commit/d2f64caf769efd0612ef26012370b2176484ebc2) |
| Xác nhận snapshot | `git ls-remote` và `git rev-parse HEAD` trùng SHA. Baseline có trong lịch sử và là tổ tiên của target. |
| Cách ly | Clone tạm, kiểm tra working tree sạch. Chỉ ghi báo cáo vào workspace. |
| Tài liệu dùng để đối chiếu | Engineering Guidelines, AGENTS, yêu cầu từng module, tài liệu cấu trúc, thiết kế API/DB và OpenAPI, audit/baseline/plan/report refactoring. Checklist tiến độ và kết quả test lịch sử được đọc như bằng chứng tham chiếu. |

Phạm vi chính gồm Backend `src/`, unit/API/integration và test support, Frontend `src/` với TypeScript, template, SCSS và test, browser harness, schema/migration/seed, bootstrap/config/middleware, package manifests và lockfiles, Compose, GitHub Actions và script video. Generated Prisma client, dependencies, builds, media fixtures dạng binary, favicon, metadata editor, skill và skill lock được loại khỏi kiểm tra nội dung. README đi kèm fixtures được giữ trong inventory.

## 3. Độ bao phủ ở cấp file

**Mức I** là đã đọc bytes nội dung và lập chỉ mục bằng checkout đúng SHA. **Mức C** là đã đọc phần triển khai, diff hoặc assertion có liên quan và dùng làm bằng chứng cho đánh giá. Mức C có thể chỉ bao phủ một phần file. Inventory đầy đủ ở Phụ lục A đánh dấu từng file theo hai mức này.

| Khu vực | Số file chỉ mục | Phần đã truy vết |
| --- | ---: | --- |
| Backend source | 175 | Auth 27, User 17, Listing 22, Media 30, Chat 17, Notification 12, Reminder 5, hạ tầng 45. Theo dõi middleware, service, repository, transaction, transport và worker theo luồng. |
| Backend test | 49 | Một API file, 34 integration file, 12 helper, test tsconfig và README fixtures. Unit spec trong nhóm Backend source. Đọc assertion mục tiêu về quyền, recovery, concurrent update, fencing và data constraints. |
| Frontend source | 191 | Auth 14, User 30, Listing 59, Media 5, Chat 35, Notification 13, Reminder 10, shell/core/shared 25. Đọc routes, request/interceptor, state, view và test theo các luồng có kết luận. |
| Browser | 10 | Chỉ mục cả harness và helper, kiểm tra cú pháp tất cả. Đọc guard DB, CDP và các assertion mục tiêu cho Auth/User, Chat, Listing, Notification và Reminder. |
| Prisma | 10 | Kiểm tra nhóm model/index, lịch sử 0001–0007, khóa provider và seed trong inventory. Đọc riêng các migration thay constraints hoặc schema. |
| Workflow và Compose | 3 | Đọc toàn bộ YAML và đối chiếu hai job CI trên SHA đích. |
| Tất cả nhóm trong scope | 507 | Gồm thêm docs, config và các script. `git ls-files` ghi nhận 558 file tracked. |

Hai lớp bằng chứng được giữ trong cùng báo cáo. Test job PASS chứng minh job chạy thành công, còn kết luận về nghiệp vụ dựa vào đường gọi và assertion có thể kiểm tra ở target.

## 4. Kiến trúc và bảy engineering rules

HTTP composition ở `createApp`, tài nguyên ở `createBackend` và wiring nghiệp vụ ở `createFeatures` cho phép test app mà không bind port. Bootstrap xác minh CORS có credential cho cookie origins, khởi động DB/Redis trước khi phục vụ, tách lifecycle Socket.IO và worker, giới hạn shutdown. Coupling chính mang ý nghĩa nghiệp vụ. Auth xác lập principal, User sở hữu profile và visibility, Listing sở hữu state/version, Media sở hữu object lifecycle, Chat sở hữu conversation/transaction, Notification đọc sự kiện persisted và Reminder đọc profile. Chưa thấy nhu cầu tách thành dịch vụ độc lập cho Đồ án 1. [`backend/src/app.ts:15`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/app.ts#L15) [`backend/src/bootstrap.ts:13`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/bootstrap.ts#L13) [`backend/src/features.ts:65`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/features.ts#L65) [`backend/src/runtime/server-runtime.ts:43`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/runtime/server-runtime.ts#L43)

| Rule | Đánh giá |
| --- | --- |
| 01 · Simplicity First | Thu gọn validation wrapper, gom cursor wire codec trong Listing, bỏ HomePage không được route dùng. Thiếu nhất quán còn lại ở invalidation và recovery được xử lý sát từng luồng. |
| 02 · Explicit Style | Discriminated result của Proposal và kết quả mutation tường minh tốt hơn cờ mutable. Tên `source` và quy ước `undefined/null/string` trong DiscoveryStore cần dựa vào comment hiện có. |
| 03 · Structure | Feature ownership và composition root rõ. Listing, Media, Chat đi qua service/public API ở biên nghiệp vụ. Module repo test cần truy cập thật để chứng minh khóa và constraint. Đồ thị import tương đối quét tĩnh không phát hiện vòng trong tập đo. |
| 04 · Business/Data | Nhiều bất biến được giữ bằng transaction và constraints. Pagination hai lượt và một số cửa sổ đồng thời còn cần regression. |
| 05 · Security/Reliability | Kiểm tra session, ownership, OTP và origin hiện diện ở các biên đã trace. Recovery Redis, telemetry worker, account cache và proxy deployment là phần còn yếu. |
| 06 · Testing | CI chạy các tầng phù hợp. Test đồng thời tiệm cận thực tế ở Backend. Thiếu browser gate cho tương tác cookie, router, realtime và thiếu test chéo cho 429. |
| 07 · Technical Debt | Diff giảm dòng source, giữ nguyên Prisma và contract versioned. Ưu tiên sửa các ca hữu hình trước khi giảm tiếp số file hoặc query. |

## 5. Backend theo workflow

### Auth

Password, phone OTP và Google đi qua route limiter, schema và identity service. Password login dùng dummy hash khi account thiếu và kiểm tra hash hiện hành dưới khóa User trước tạo phiên. Google ràng buộc proof, subject và explicit link cho email đã được sở hữu. Refresh băm token, đọc ứng viên, khóa User, đọc lại rồi update có điều kiện. Middleware bearer kiểm tra phiên server, vì vậy JWT còn hạn vẫn mất quyền sau khi revoke. Credential service ràng buộc proof theo phiên và thao tác, thực thi revoke trong transaction đổi mật khẩu. Giữ những kiểm tra này khi cải thiện Redis và đa tab. [`backend/src/modules/auth/auth.routes.ts:17`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/auth.routes.ts#L17) [`backend/src/modules/auth/identity.service.ts:64`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/identity.service.ts#L64) [`backend/src/modules/auth/identity.service.ts:117`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/identity.service.ts#L117) [`backend/src/modules/auth/session.service.ts:37`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/session.service.ts#L37) [`backend/src/modules/auth/session.service.ts:76`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/session.service.ts#L76) [`backend/src/modules/auth/credential.service.ts:28`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/credential.service.ts#L28) [`backend/src/modules/auth/redis/ephemeral-auth.ts:78`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/redis/ephemeral-auth.ts#L78)

### User

DTO public và private được phân biệt ở service. Follow/Block khóa cả cặp User, đọc lại phiên và kiểm tra tương tác. Block xóa Follow hai chiều, Unblock chỉ bỏ Block. Avatar tách xử lý ảnh khỏi cập nhật liên kết. Luồng xóa yêu cầu re-auth và chuyển lifecycle có điều kiện, snapshot Chat/Media có retention riêng. Worker lấy lease, chuẩn bị dưới khóa, xóa object ngoài transaction, rồi xác minh sạch trước khi hoàn tất và xóa credential. Backup sau khi triển khai là nghĩa vụ riêng trong yêu cầu User. [`backend/src/modules/user/user.service.ts:25`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/user/user.service.ts#L25) [`backend/src/modules/user/user.service.ts:119`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/user/user.service.ts#L119) [`backend/src/modules/user/avatar.service.ts:17`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/user/avatar.service.ts#L17) [`backend/src/modules/user/deletion/deletion.service.ts:14`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/user/deletion/deletion.service.ts#L14) [`backend/src/modules/user/deletion/deletion.worker.ts:38`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/user/deletion/deletion.worker.ts#L38) [`docs/requirements/modules/USER_REQUIREMENTS.md:39`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/docs/requirements/modules/USER_REQUIREMENTS.md#L39)

### Listing

Create/update lưu Listing và manifest cùng transaction. Owner mutation kiểm tra `expectedVersion`, quyền và lifecycle. Listing update tạo event khi có Conversation liên quan. Public Discovery có keyset và projection kiểm tra lại owner/visibility, còn Follow đi qua khóa User/Listing và unique pair. Kiểm tra lại projection là một lớp bảo vệ cần giữ, nhưng cơ chế `limit + 1` hiện có thể hết trang giả. SORT RANDOM và search cần đo plan với dữ liệu thật trước khi tăng index hoặc thêm cache. [`backend/src/modules/listing/listing.service.ts:31`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing.service.ts#L31) [`backend/src/modules/listing/listing.service.ts:122`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing.service.ts#L122) [`backend/src/modules/listing/listing-discovery.service.ts:27`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-discovery.service.ts#L27) [`backend/src/modules/listing/listing-discovery.repository.ts:64`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-discovery.repository.ts#L64) [`backend/src/modules/listing/listing-follow.service.ts:17`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-follow.service.ts#L17)

### Media

Listing upload nhận raw bytes, staging có dung lượng, concurrency, abort và timeout. File thực được kiểm tra bằng Sharp hoặc FFprobe/FFmpeg. Hai writer dùng chung bước revalidate phiên/asset sau khi storage ghi, rồi mới trả TEMP ID. Manifest lock và validate các media ID, giữ cover/order, attach và cancel dưới cùng transaction với Listing. Cleanup tách object I/O và xác nhận phiên bản trước khi kết thúc. Range video kiểm tra length và quyền. Đường đọc chậm vẫn có thể kéo dài lock. [`backend/src/modules/media/listing-staging.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-staging.ts#L1) [`backend/src/modules/media/listing-upload.controller.ts:9`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-upload.controller.ts#L9) [`backend/src/modules/media/listing-upload.service.ts:18`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-upload.service.ts#L18) [`backend/src/modules/media/listing-upload.service.ts:73`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-upload.service.ts#L73) [`backend/src/modules/media/listing-manifest.service.ts:28`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-manifest.service.ts#L28) [`backend/src/modules/media/listing-manifest.service.ts:88`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-manifest.service.ts#L88) [`backend/src/modules/media/media-cleanup.service.ts:12`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/media-cleanup.service.ts#L12) [`backend/src/modules/media/video-process.ts:4`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/video-process.ts#L4)

### Chat

Truy cập Conversation kiểm tra membership sơ bộ, khóa tài nguyên và đọc lại quyền. Send dùng `requestId` và payload hash, ghi message, conversation activity và outbox cùng transaction. Receipt chỉ tiến tới mốc mới hơn. Proposal tách reservation, copy ảnh và publish, kiểm tra nguồn Listing version/cycle khi quay lại transaction, bảo toàn snapshot lịch sử khi Listing đổi hoặc bị ẩn. Accept dùng chung cập nhật miền Listing. Gateway revalidate session trước use và trước emit. Chi phí hiện tăng theo số socket trong namespace. [`backend/src/modules/chat/chat-access.ts:14`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/chat-access.ts#L14) [`backend/src/modules/chat/conversation.service.ts:16`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/conversation.service.ts#L16) [`backend/src/modules/chat/message.service.ts:25`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/message.service.ts#L25) [`backend/src/modules/chat/message.service.ts:103`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/message.service.ts#L103) [`backend/src/modules/chat/proposal.service.ts:24`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/proposal.service.ts#L24) [`backend/src/modules/chat/proposal.service.ts:187`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/proposal.service.ts#L187) [`backend/src/modules/chat/realtime/chat.gateway.ts:63`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/realtime/chat.gateway.ts#L63)

### Notification

Consumer chỉ claim ba event type thuộc Notification, recheck eligibility sau khóa User/recipient, persist notification và processed receipt rồi emit. Một MESSAGE unread mỗi Conversation/recipient dựa vào unique constraint, service giữ watermark cả khi đã đọc/xóa. `expectedEventId` và `asOf` bảo vệ khỏi đọc nhầm hoạt động tới sau. Presence lấy tại thời điểm gửi, có TTL và kiểm tra session khi dùng. `listing.updated` có fan-out riêng. [`backend/src/modules/notification/notification-outbox.repository.ts:30`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification-outbox.repository.ts#L30) [`backend/src/modules/notification/notification-outbox.repository.ts:111`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification-outbox.repository.ts#L111) [`backend/src/modules/notification/notification-outbox.repository.ts:187`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification-outbox.repository.ts#L187) [`backend/src/modules/notification/notification-source.service.ts:28`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification-source.service.ts#L28) [`backend/src/modules/notification/notification.service.ts:57`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification.service.ts#L57) [`backend/src/modules/notification/conversation-presence.ts:38`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/conversation-presence.ts#L38)

### Reminder

Backend đọc hồ sơ qua User, trả field codes và giữ một lượt mỗi AuthSession bằng Redis `SET NX EX`. GET chỉ đánh giá. POST không cấp lượt nếu đầy đủ. Refresh giữ sessionId. Frontend mở card theo identity, bỏ mục sau profile evaluation, invalidates response khi dismiss. Thiết kế chấp nhận mất lượt nếu response POST bị mất sau khi Redis cấp. Đây là trade-off đã được nêu tường minh. [`backend/src/modules/reminder/reminder.service.ts:14`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/reminder/reminder.service.ts#L14) [`backend/src/modules/reminder/reminder.service.ts:34`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/reminder/reminder.service.ts#L34) [`frontend/src/app/features/reminder/state/reminder.state.ts:20`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/reminder/state/reminder.state.ts#L20) [`docs/api/REMINDER_DESIGN.md:12`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/docs/api/REMINDER_DESIGN.md#L12)

## 6. Frontend theo workflow

| Feature | Bằng chứng và đánh giá |
| --- | --- |
| Shell/Auth | Guard định tuyến ACTIVE/PENDING_DELETION, session restore xử lý deadline và share refresh trong cùng service. Interceptor không replay mutation 401 và giới hạn retry read. Nút retry chuyển từ login về returnUrl đã kiểm tra. Sau 429, các consumer bên ngoài interceptor cần xử lý cùng ngữ nghĩa. [`frontend/src/app/app.routes.ts:4`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/app.routes.ts#L4) [`frontend/src/app/app.ts:29`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/app.ts#L29) [`frontend/src/app/core/auth/session-destination.ts:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/core/auth/session-destination.ts#L3) [`frontend/src/app/core/auth/auth.interceptor.ts:9`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/core/auth/auth.interceptor.ts#L9) |
| User | Các trang Account/Edit/Contacts dùng root ProfileStore và state theo trang. Response cũ bị loại theo identity. Giá trị đã cache vẫn có cửa sổ tồn tại giữa hai login ACTIVE. [`frontend/src/app/features/user/state/profile.store.ts:12`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/state/profile.store.ts#L12) [`frontend/src/app/features/user/pages/account.page.html:12`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/pages/account.page.html#L12) [`frontend/src/app/features/user/pages/contacts.page.html:12`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/pages/contacts.page.html#L12) |
| Listing | Discovery quản lý hủy request, dedup và scope. ListingFollowState dùng marker đọc để không ghi đè mutation mới. Editor gửi version, tránh retry mù và chặn rời trang với draft. [`frontend/src/app/features/listing/state/discovery.store.ts:32`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/listing/state/discovery.store.ts#L32) [`frontend/src/app/features/listing/state/listing-follow.state.ts:47`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/listing/state/listing-follow.state.ts#L47) [`frontend/src/app/features/listing/state/listing-editor.ts:169`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/listing/state/listing-editor.ts#L169) [`frontend/src/app/features/listing/pages/editor.page.ts:96`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/listing/pages/editor.page.ts#L96) |
| Media | API gửi raw upload với timeout riêng và decode TEMP trước nhận ID. Draft dùng object URL, thu hồi/cancel khi bỏ. Manifest tường minh, giữ cover và thứ tự ảnh. Server xử lý các lỗi phiên/cleanup cuối. [`frontend/src/app/features/media/data-access/media-upload.api.ts:13`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/media/data-access/media-upload.api.ts#L13) [`frontend/src/app/features/media/data-access/media-upload.api.ts:49`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/media/data-access/media-upload.api.ts#L49) [`frontend/src/app/features/media/state/media-draft.ts:185`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/media/state/media-draft.ts#L185) |
| Chat | Workspace giữ Inbox qua điều hướng, ConversationState dùng identity/revision/historyVersion và merge theo ID. Composer giữ idempotency key khi retry. Template có trạng thái loading/error và phân biệt layout mobile. Event batching và socket refresh vẫn có lỗ hổng về tính cập nhật. [`frontend/src/app/features/chat/pages/workspace.page.ts:24`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/pages/workspace.page.ts#L24) [`frontend/src/app/features/chat/state/conversation.state.ts:40`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/state/conversation.state.ts#L40) [`frontend/src/app/features/chat/state/conversation.state.ts:106`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/state/conversation.state.ts#L106) [`frontend/src/app/features/chat/pages/conversation.page.html:105`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/pages/conversation.page.html#L105) |
| Notification | Root state reset theo identity, tách notification events dạng stream, re-fetch REST khi reconnect/focus. Read mutation điều hướng sau khi kiểm tra generation. Mỗi event lại gọi list và count, có thể tăng request khi burst. [`frontend/src/app/features/notification/state/notification.state.ts:32`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/notification/state/notification.state.ts#L32) [`frontend/src/app/features/notification/state/notification.state.ts:88`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/notification/state/notification.state.ts#L88) [`frontend/src/app/features/notification/state/notification.state.ts:172`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/notification/state/notification.state.ts#L172) |
| Reminder | Card nằm trong shell, lifecycle theo identity và profile response thay vì từng token rotation. Các unit spec kiểm tra refresh, bỏ qua, retry và response cũ. [`frontend/src/app/features/reminder/state/reminder.state.ts:20`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/reminder/state/reminder.state.ts#L20) [`frontend/src/app/features/reminder/state/reminder.state.spec.ts:64`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/reminder/state/reminder.state.spec.ts#L64) |

## 7. Database và migration

`backend/prisma/schema.prisma` là schema ứng dụng. SQL migration là nơi bảo toàn các biểu thức và partial constraints ngoài Prisma DSL. Không có thay đổi schema, migration hoặc OpenAPI trong dải commit được review. Các foreign key RESTRICT ở Chat/Media và dấu xóa mềm làm rõ lý do giữ tombstone. Unique requestId của Message, partial unique proposal đang chờ và proposal accepted theo cycle, cover/video mỗi Listing, unread MESSAGE và processed-event receipt bảo vệ ghi đồng thời. [`backend/prisma/schema.prisma:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/schema.prisma#L1) [`backend/prisma/migrations/0001_init/migration.sql:412`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/migrations/0001_init/migration.sql#L412) [`backend/prisma/migrations/0001_init/migration.sql:762`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/migrations/0001_init/migration.sql#L762) [`backend/prisma/migrations/0001_init/migration.sql:872`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/migrations/0001_init/migration.sql#L872)

| Migration | Đánh giá tĩnh |
| --- | --- |
| `0001_init` | Tables, enum, FK, constraints giá/media/state, index cho keyset và GIN trigram giúp query phổ biến. Kiểm tra query plan cho selective filter và RANDOM trước khi thêm index. |
| `0002_fix_media_duration` | Đổi duration constraint trong transaction, ảnh không có duration, video có duration hợp lệ. |
| `0003_reject_nan_prices` | Loại NaN cho giá Listing và Proposal, giữ ý nghĩa snapshot cũ có thể null. |
| `0004_auth_user_preparation` | Preflight dưới exclusive table lock, từ chối dữ liệu mâu thuẫn, đổi sang partial unique verified email. Cần có dữ liệu đại diện nếu đo thời gian chặn migration. |
| `0005_listing_media_preparation` | Xác minh constraint hiện hành và rows trước khi đổi scope Listing Media. Không có bước rewrite rows. |
| `0006_chat_module` | Backfill activity từ lịch sử, thêm delivered cursor, upload scope và snapshot. Transaction chứa cả backfill và DDL. |
| `0007_chat_reservation_version` | Chặn PREPARING thiếu sourceListingVersion, bù SQL CHECK có thể chấp nhận UNKNOWN. |

Các migration 0002–0007 đã đối chiếu với bảng và use case tương ứng. Lần CI target áp dụng migration vào database mới. Chất lượng apply trên database lâu đời và chi phí lock/backfill ở kích thước vận hành chưa được đo. [`backend/prisma/migrations/0002_fix_media_duration/migration.sql:5`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/migrations/0002_fix_media_duration/migration.sql#L5) [`backend/prisma/migrations/0003_reject_nan_prices/migration.sql:5`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/migrations/0003_reject_nan_prices/migration.sql#L5) [`backend/prisma/migrations/0004_auth_user_preparation/migration.sql:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/migrations/0004_auth_user_preparation/migration.sql#L3) [`backend/prisma/migrations/0005_listing_media_preparation/migration.sql:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/migrations/0005_listing_media_preparation/migration.sql#L3) [`backend/prisma/migrations/0006_chat_module/migration.sql:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/migrations/0006_chat_module/migration.sql#L3) [`backend/prisma/migrations/0007_chat_reservation_version/migration.sql:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/migrations/0007_chat_reservation_version/migration.sql#L1) Seed catalog kiểm tra production ban đầu, xác minh tên DB qua connection và upsert trong transaction. [`backend/prisma/seed.ts:6`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/prisma/seed.ts#L6)

## 8. Security và reliability

- **Session và CSRF.** Refresh/logout cookie-only có kiểm tra Origin. Auth dùng bearer cho quyền và kiểm tra session persisted. Re-auth, OTP, Google nonce và quota dùng Redis. Đường phát lỗi không in raw credentials trong các middleware đã đọc. [`backend/src/modules/auth/http/auth.cookies.ts:16`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/http/auth.cookies.ts#L16) [`backend/src/modules/auth/http/cookie-origin.ts:4`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/http/cookie-origin.ts#L4) [`backend/src/modules/auth/session.service.ts:37`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/session.service.ts#L37) [`backend/src/shared/middleware/error-handler.ts:5`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/shared/middleware/error-handler.ts#L5) [`backend/src/shared/logger/logger.ts:10`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/shared/logger/logger.ts#L10)
- **Account isolation.** Kiểm tra principal/ownership nằm phía server. Frontend Chat, Notification, Media và Listing có nhiều generation/revision checks có giá trị. Root ProfileStore cần ràng buộc giá trị đã lưu với identity đang đọc. [`backend/src/modules/chat/chat-access.ts:14`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/chat-access.ts#L14) [`backend/src/modules/notification/notification.service.ts:10`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification.service.ts#L10) [`frontend/src/app/features/user/state/profile.store.ts:6`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/state/profile.store.ts#L6)
- **Upload.** Phân loại từ nội dung, giới hạn dung lượng/run time, subprocess không shell, staging private, kiểm tra quyền trước delivery, TEMP và orphan recovery có chức năng riêng. S3 thực, filesystem ACL khi triển khai và tải đồng thời cần kiểm chứng môi trường. [`backend/src/modules/media/listing-upload.service.ts:18`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-upload.service.ts#L18) [`backend/src/modules/media/video-config.ts:5`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/video-config.ts#L5) [`backend/src/modules/media/video-process.ts:4`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/video-process.ts#L4) [`backend/src/modules/media/media-orphan-recovery.service.ts:4`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/media-orphan-recovery.service.ts#L4)
- **Vận hành.** Fail-closed của Redis đáng giữ. Giới hạn thực tế là client Redis không tự phục hồi, worker có retry nhưng thiếu tín hiệu, Socket.IO/presence trong một process và quota theo IP cần đối chiếu topology deploy. [`backend/src/modules/auth/redis/redis-store.ts:11`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/redis/redis-store.ts#L11) [`backend/src/jobs/cleanup-loop.ts:24`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/jobs/cleanup-loop.ts#L24) [`backend/src/modules/chat/realtime/chat.gateway.ts:146`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/realtime/chat.gateway.ts#L146) [`backend/src/shared/middleware/rate-limit.ts:5`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/shared/middleware/rate-limit.ts#L5)

## 9. Chất lượng test suite

| Tầng | Kiểm chứng được từ test source | Thiếu bằng chứng |
| --- | --- | --- |
| Backend unit/API | App test không cần mở port, API contract và normalize lỗi có test. Cursor có fixture wire cũ, Reminder xét tám tổ hợp. FFmpeg thực được dùng cho video. [`backend/src/app.spec.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/app.spec.ts#L1) [`backend/tests/api/core.test.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/api/core.test.ts#L1) [`backend/src/modules/listing/listing-cursor.spec.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-cursor.spec.ts#L1) [`backend/src/modules/listing/listing-discovery-cursor.spec.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-discovery-cursor.spec.ts#L1) [`backend/src/modules/reminder/reminder.spec.ts:26`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/reminder/reminder.spec.ts#L26) | Không suy ra tất cả status, lỗi đa phần input hay route có coverage chỉ từ số lượng test. |
| Integration | Refresh có đúng một winner và access session revoked bị từ chối. Account management kiểm tra email ownership và Follow/Block. Listing kiểm tra reread sau khóa thực. Media kiểm tra rollback khi attach đua cleanup. Notification bắt stale lease và stale read boundary. Reminder đua nhiều requests. [`backend/tests/integration/auth-security.test.ts:113`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/auth-security.test.ts#L113) [`backend/tests/integration/account-management.test.ts:346`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/account-management.test.ts#L346) [`backend/tests/integration/listing-discovery.test.ts:660`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/listing-discovery.test.ts#L660) [`backend/tests/integration/media-lifecycle.test.ts:212`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/media-lifecycle.test.ts#L212) [`backend/tests/integration/notification-module.test.ts:120`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/notification-module.test.ts#L120) [`backend/tests/integration/notification-module.test.ts:294`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/notification-module.test.ts#L294) [`backend/tests/integration/reminder-module.test.ts:48`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/reminder-module.test.ts#L48) | Thiếu biến thể Redis disconnect/reconnect, Discovery giữa hai projection reads, delayed socket refresh và tải chồng transaction/worker. |
| Angular | Có stale-response tests cho Chat, identity tests cho Notification/Reminder, component tests chạy trong môi trường Angular test. Interceptor spec xác minh 429 giữ session và không gửi mutation. [`frontend/src/app/features/chat/state/conversation.state.spec.ts:156`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/state/conversation.state.spec.ts#L156) [`frontend/src/app/features/notification/state/notification.state.spec.ts:76`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/notification/state/notification.state.spec.ts#L76) [`frontend/src/app/features/reminder/state/reminder.state.spec.ts:99`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/reminder/state/reminder.state.spec.ts#L99) [`frontend/src/app/core/auth/auth.interceptor.spec.ts:141`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/core/auth/auth.interceptor.spec.ts#L141) | Spec hiện hành không chứng minh socket tự nối lại sau 429 hoặc observe mọi invalidation trong burst. Test app retry dùng mocked request. [`frontend/src/app/app.spec.ts:64`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/app.spec.ts#L64) |
| Browser/E2E | Harness dùng CDP, có logout/password restore, viewport, Chat history, sidebar, ảnh, Listing, Notification và Reminder. Một số harness khởi động Backend test riêng, Auth kiểm tra DB trước khi chạy. Notification harness gọi worker tường minh sau persistence, vì vậy bằng chứng tập trung vào producer/consumer và UI, với lịch polling production cần test riêng. [`frontend/e2e/auth-user.cjs:44`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/auth-user.cjs#L44) [`frontend/e2e/chat-ui.cjs:50`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/chat-ui.cjs#L50) [`frontend/e2e/cdp.cjs:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/cdp.cjs#L1) [`frontend/e2e/backend.cjs:17`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/backend.cjs#L17) [`frontend/e2e/chat.cjs:69`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/chat.cjs#L69) [`frontend/e2e/listing-management.cjs:68`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/listing-management.cjs#L68) [`frontend/e2e/listing-follow.cjs:85`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/listing-follow.cjs#L85) [`frontend/e2e/listing.cjs:50`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/listing.cjs#L50) [`frontend/e2e/notification.cjs:54`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/notification.cjs#L54) [`frontend/e2e/reminder.cjs:65`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/reminder.cjs#L65) | Không có job browser cho target. Chưa xác nhận cross-tab recovery, S3 thật, provider thật và cross-browser. |

Backend Vitest tách spec trong src, API và integration. Integration chạy tuần tự theo file để hạn chế va chạm test state. Frontend strictTemplates được kiểm bằng compiler trong CI. [`backend/vitest.config.ts:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/vitest.config.ts#L3) [`backend/vitest.api.config.ts:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/vitest.api.config.ts#L3) [`backend/vitest.integration.config.ts:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/vitest.integration.config.ts#L3) [`frontend/tsconfig.json:19`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/tsconfig.json#L19)

Test count từ báo cáo cũ chỉ mô tả lần chạy được báo cáo khi đó. Kết quả target trong mục 16 lấy từ Actions jobs và các kiểm tra tĩnh trong lần review này.

## 10. CI và cấu hình

- **Backend CI** khởi động Redis và PostgreSQL service riêng, kiểm tra đích DB thực trước migrate, dùng npm lock, kiểm phiên bản Prisma, validate/generate, unit/API/integration, typecheck và build. **Frontend CI** chạy Angular template compiler, tsc, unit/component và build production, có concurrency cancel. Cả hai chỉ khai báo workflow cho push/PR tới `develop` và `main`. [`.github/workflows/backend-ci.yml:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/.github/workflows/backend-ci.yml#L1) [`.github/workflows/backend-ci.yml:88`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/.github/workflows/backend-ci.yml#L88) [`.github/workflows/frontend-ci.yml:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/.github/workflows/frontend-ci.yml#L1)
- **Compose** là hỗ trợ hạ tầng PostgreSQL/Redis local, bind loopback và dùng external volume PostgreSQL có tên cố định. Redis tắt persistence trong file này, phù hợp dữ liệu tạm khi coi restart Redis là mất session-ephemeral state. Không có Dockerfile ứng dụng trong snapshot. Không kết nối hay thao tác volume. [`compose.yaml:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/compose.yaml#L1)
- **Cấu hình** kiểm tra database name theo environment và schema, tách config HTTP/Auth/Video, production từ chối fake provider/local media. `prisma:generate` trong manifest và lệnh CI có khác nhau, cần dùng lệnh có config đã được README hướng dẫn. [`backend/src/config/database-url.ts:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/config/database-url.ts#L3) [`backend/src/config/auth-config.ts:57`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/config/auth-config.ts#L57) [`backend/src/modules/media/video-config.ts:5`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/video-config.ts#L5) [`backend/package.json:16`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/package.json#L16) [`backend/README.md:19`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/README.md#L19)
- **Dependencies** manifests và lockfiles giữ nguyên so với baseline. CI đã chạy npm ci cho hai phía trên target. Prisma CLI/adapter/client được xác minh ở job. Báo cáo cũ nêu advisory từ graph transitive, cần audit lại với dữ liệu advisory mới và xác định reachability/packaging. Kiểm tra độc lập registry advisories và full unused-dependency analysis **NOT RUN**. [`backend/package.json:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/package.json#L1) [`frontend/package.json:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/package.json#L1) [`backend/package-lock.json:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/package-lock.json#L1) [`frontend/package-lock.json:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/package-lock.json#L1) [`docs/CODEBASE_AUDIT.md:194`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/docs/CODEBASE_AUDIT.md#L194)

## 11. Findings hợp nhất

**Đọc phân loại.** Lỗi xác định tĩnh là hệ quả cụ thể từ mã và điều kiện nêu trong mục. Rủi ro vận hành hoặc hiệu năng có thể phụ thuộc tải, cấu hình hoặc môi trường. Mỗi đề xuất test bên dưới mô tả bất biến cần giữ trong suite cách ly.

### LR-01 · P2 · Auth/Chat · Regression recovery khi refresh bị giới hạn

**Bằng chứng và nguyên nhân.** SessionService giữ token/generation khi refresh trả 429. ChatRealtime gọi refresh khi bị server disconnect hoặc nhận `connect_error UNAUTHENTICATED`. Nhánh lỗi chỉ báo hết phiên. Token giữ nguyên nên effect tạo socket không được kích hoạt lại theo token. Biến `refreshing` ở nhánh connect_error cũng không hạ trong vòng đời socket đó. Sau server disconnect, socket cần được chủ động nối lại hoặc được tạo mới. [`frontend/src/app/core/auth/session.service.ts:101`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/core/auth/session.service.ts#L101) [`frontend/src/app/features/chat/state/chat-realtime.ts:26`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/state/chat-realtime.ts#L26) [`frontend/src/app/features/chat/state/chat-realtime.ts:64`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/state/chat-realtime.ts#L64) [Socket.IO client lifecycle](https://socket.io/docs/v4/client-socket-instance/#disconnect)

**Workflow, tác động, độ tin cậy.** Auth recovery → realtime Chat và Notification. UI có thể báo hết phiên, vẫn hiện ACTIVE và không tự nhận invalidation cho đến khi một đường khác xoay token hoặc người dùng tải lại. Cao qua truy vết tĩnh. Chưa chạy kịch bản browser này.

**Khắc phục và regression.** Phân loại lỗi transient và terminal trong recovery socket. Tôn trọng thời gian quota nếu có, retry có giới hạn hoặc cho người dùng retry tường minh, đặt lại cờ khi hoàn tất và ngừng theo identity. Unit kiểm tra 429 giữ auth, nhánh recovery vẫn có thể chạy lần tiếp, kết nối mới resync. Browser smoke ghép disconnect, 429, hết quota và invalidation. Spec HTTP hiện tại giữ nguyên. [`frontend/src/app/core/auth/auth.interceptor.spec.ts:141`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/core/auth/auth.interceptor.spec.ts#L141)

**Nguồn gốc.** Hệ quả của `868ab2c`. Baseline gọi clear với mọi refresh error trong cùng generation, nên không có tổ hợp session còn ACTIVE và nhánh recovery cũ sau 429. [SessionService tại baseline](https://github.com/DaimanBao/looply/blob/d2f64caf769efd0612ef26012370b2176484ebc2/frontend/src/app/core/auth/session.service.ts#L102)

### LR-02 · P2 · Chat · Mất invalidation của hội thoại đang mở

**Bằng chứng và nguyên nhân.** ChatRealtime ghi ID cuối vào `changedId` và tăng revision chung. Effect của ConversationPage đọc cặp giá trị mới nhất, chỉ gọi load nếu ID khớp, ID rỗng hoặc route/target đổi. Nếu invalidation A rồi B được gộp trước lúc effect chạy khi đang mở A, UI chỉ thấy B. Inbox có thể refresh trong khi History A đứng yên. [`frontend/src/app/features/chat/state/chat-realtime.ts:44`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/state/chat-realtime.ts#L44) [`frontend/src/app/features/chat/pages/conversation.page.ts:83`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/pages/conversation.page.ts#L83) [Angular effects](https://angular.dev/guide/signals/effect)

**Workflow, tác động, độ tin cậy.** Gửi tin, đổi receipt hoặc proposal ở nhiều Conversation. Một cập nhật bị trễ tới focus, reconnect, invalidation tiếp theo của A hoặc reload. Cao qua code và semantics effect. Tần suất theo tải chưa đo.

**Khắc phục và regression.** Cho ConversationPage theo dõi invalidation đúng Conversation, có reconnect refresh riêng. Dùng sự kiện theo ID hoặc một tập ID đã thay đổi trong cửa sổ gộp. Test nhận A/B trước một lần flush, đang mở A, kiểm tra history cập nhật và draft giữ nguyên. Giữ test revocation và reconnect hiện tại. [`backend/tests/integration/chat-realtime.test.ts:194`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/chat-realtime.test.ts#L194)

**Nguồn gốc.** Có từ baseline, được xác nhận lại ở target. Refactor thay bố cục điều kiện, giữ last-ID semantics. [ConversationPage tại baseline](https://github.com/DaimanBao/looply/blob/d2f64caf769efd0612ef26012370b2176484ebc2/frontend/src/app/features/chat/pages/conversation.page.ts#L83)

### LR-03 · P2 · Listing · Kết thúc keyset sớm sau khi projection loại rows

**Bằng chứng và nguyên nhân.** SQL candidates chỉ lấy `limit + 1`. Lượt projection sau lọc lại visibility. Service tính còn trang dựa trên `visible.length > limit`. Nếu một row trong batch mất visibility giữa hai lượt, vẫn còn rows sau batch nhưng service có thể trả `nextCursor: null`. Khóa viewer riêng không giữ ổn định trạng thái của mọi Listing/owner trong candidate scan. [`backend/src/modules/listing/listing-discovery.repository.ts:78`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-discovery.repository.ts#L78) [`backend/src/modules/listing/listing-discovery.repository.ts:94`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-discovery.repository.ts#L94) [`backend/src/modules/listing/listing-discovery.service.ts:27`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-discovery.service.ts#L27) [`backend/src/modules/listing/listing-discovery.service.ts:46`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-discovery.service.ts#L46)

**Workflow, tác động, độ tin cậy.** Discovery, owner-public và Followed Listings. Frontend coi null là đã hết để dừng tải. Nhiều kết quả hợp lệ phía sau bị bỏ đến lần tải mới. Cao về đường code, cần test có kiểm soát timing. [`frontend/src/app/features/listing/state/discovery.store.ts:22`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/listing/state/discovery.store.ts#L22)

**Khắc phục và regression.** Giữ visibility check, lấy tiếp candidate bounded và xác định continuation dựa trên mốc đã scan khi projection loại hàng. Kiểm tra cả trang rỗng, tie-break, owner hidden/deleted và không trùng giữa các trang. Thêm test chặn giữa hai query với tập lớn hơn `limit + 1`, kiểm tra không lộ row mất quyền. Test hiện tại về concurrent follow và lock reread kiểm một ranh giới khác. [`backend/tests/integration/listing-discovery.test.ts:612`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/listing-discovery.test.ts#L612)

**Nguồn gốc.** Đã có ở baseline. `flatMap` và typed projection làm code rõ hơn, giữ công thức continuation. [Discovery service tại baseline](https://github.com/DaimanBao/looply/blob/d2f64caf769efd0612ef26012370b2176484ebc2/backend/src/modules/listing/listing-discovery.service.ts#L45)

### LR-04 · P2 · Auth/Reminder · Redis mất kết nối cần restart

**Bằng chứng và nguyên nhân.** `reconnectStrategy: false`, offline queue tắt, error handler rỗng. Eval trả unavailable nếu client chưa ready. Bootstrap gọi connect một lần trong startup. Auth router qua Redis limiter cả với refresh/logout. Reminder presentation cũng đi qua adapter. [`backend/src/modules/auth/redis/redis-store.ts:11`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/redis/redis-store.ts#L11) [`backend/src/bootstrap.ts:44`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/bootstrap.ts#L44) [`backend/src/modules/auth/auth.routes.ts:20`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/auth.routes.ts#L20) [`backend/src/modules/reminder/reminder.service.ts:41`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/reminder/reminder.service.ts#L41)

**Workflow, tác động, độ tin cậy.** Sau outage tạm, Auth routes và Reminder presentation tiếp tục lỗi trong process đó dù Redis đã phục hồi. Bearer session còn hạn có thể dùng các đường chỉ cần DB. Cao, phù hợp runbook hiện tại. [`backend/README.md:109`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/README.md#L109)

**Khắc phục và regression.** Chọn cơ chế recovery có giới hạn và health signal rõ. Tiếp tục fail-closed khi disconnected, kiểm lại Redis DB trước phục vụ và tránh replay OTP/proof. Test service restart Redis cách ly, 503 khi outage và khôi phục chức năng với key/TTL còn nguyên khi store giữ dữ liệu.

**Nguồn gốc.** Có từ baseline. Adapter và startup liên quan không đổi.

### LR-05 · P3 · User/Frontend · Cache profile không gắn với identity hiện hành

**Bằng chứng và nguyên nhân.** Root ProfileStore chỉ reset khi `authenticated()` thành false. `SessionService.accept` tăng generation và đặt token mới mà có thể giữ trạng thái authenticated. `retainResponse` chặn response muộn nhưng giá trị đã cache chưa gắn identity. UsernamePage đọc `usernameChangedAt` trực tiếp để hiện ngày cooldown trước khi profile mới tới. Account/Contacts chủ động clear khi vào trang, còn EditProfile có gate `ready()`. [`frontend/src/app/features/user/state/profile.store.ts:12`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/state/profile.store.ts#L12) [`frontend/src/app/core/auth/session.service.ts:68`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/core/auth/session.service.ts#L68) [`frontend/src/app/app.routes.ts:61`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/app.routes.ts#L61) [`frontend/src/app/features/auth/pages/login.page.ts:42`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/auth/pages/login.page.ts#L42) [`frontend/src/app/features/user/pages/username.page.ts:23`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/pages/username.page.ts#L23) [`frontend/src/app/features/user/pages/username.page.html:5`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/pages/username.page.html#L5) [`frontend/src/app/features/user/pages/account.page.ts:22`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/pages/account.page.ts#L22) [`frontend/src/app/features/user/pages/contacts.page.ts:43`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/pages/contacts.page.ts#L43) [`frontend/src/app/features/user/pages/edit-profile.page.html:8`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/pages/edit-profile.page.html#L8)

**Workflow, tác động, độ tin cậy.** Đổi từ A sang B trong cùng SPA mà token chưa qua null và vào thẳng Username. Có thể hiện ngày cooldown của A cho đến khi đọc được B, hoặc giữ thông tin cũ khi GET lỗi. Cao về ranh giới cache, trung bình về tần suất đường chuyển tài khoản này. Phân quyền đổi username nằm ở Backend.

**Khắc phục và regression.** Lưu profile cùng identity version và trả null trên mismatch, giữ cùng cache qua rotation hợp lệ. Test A → B không qua clear, đi thẳng Username với API B trả trễ hoặc lỗi. Mở rộng test đang kiểm các response bị trễ hoặc sign out. [`frontend/src/app/features/user/state/profile.store.spec.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/user/state/profile.store.spec.ts#L1)

**Nguồn gốc.** Có từ baseline. ProfileStore không đổi.

### LR-06 · P2 · Notification/User/Media · Retry thiếu tín hiệu chẩn đoán

**Bằng chứng và nguyên nhân.** Worker Notification và account/media catch rộng, gọi `fail` để lên lịch rồi trả bình thường. CleanupLoop chỉ log exception thoát khỏi `runOnce`. `lastError` cố định hữu ích để loại PII nhưng khó phân biệt transient, dữ liệu không hợp lệ và stale lease. Notification đặt process và emit cùng try. Event transport thông thường dùng allSettled, vì vậy lỗi từng listener cũng không hiện trong retry. [`backend/src/modules/notification/notification.worker.ts:18`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification.worker.ts#L18) [`backend/src/modules/notification/notification-outbox.repository.ts:201`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification-outbox.repository.ts#L201) [`backend/src/modules/notification/notification.events.ts:12`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification.events.ts#L12) [`backend/src/modules/user/deletion/deletion.worker.ts:18`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/user/deletion/deletion.worker.ts#L18) [`backend/src/jobs/cleanup-loop.ts:24`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/jobs/cleanup-loop.ts#L24)

**Workflow, tác động, độ tin cậy.** Listing/Chat notification, account deletion và media cleanup có thể trễ lâu, dashboard hoặc log ứng dụng thiếu tín hiệu cho người vận hành. Cao về code, chưa đo tần suất. Lease fencing vẫn bảo vệ trạng thái.

**Khắc phục và regression.** Ghi log/metric cho job kind, attempt, safe failure code và số job quá hạn. Tách durable processing khỏi transport diagnostics. Test retry thật, lease mất, lỗi emit sau commit và log không chứa payload hoặc PII. [`backend/tests/integration/notification-module.test.ts:294`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/notification-module.test.ts#L294) [`backend/tests/integration/account-deletion.test.ts:181`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/account-deletion.test.ts#L181)

**Nguồn gốc.** Có từ baseline. Worker được kiểm lại ở target.

### LR-07 · P2 · CI · FFmpeg pin tái tạo được byte, nguồn phân phối có hạn

**Bằng chứng và nguyên nhân.** Target đổi pin sang daily release 17/11 với checksum mới, nhưng vẫn tải trực tiếp từ upstream ở mỗi Backend run. Upstream giữ 14 daily builds gần nhất và giữ bản cuối tháng hai năm. Daily pin biến mất sẽ làm bước provision fail trước các test. [`scripts/setup-video-tools.mjs:10`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/scripts/setup-video-tools.mjs#L10) [`.github/workflows/backend-ci.yml:67`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/.github/workflows/backend-ci.yml#L67) [`backend/README.md:188`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/README.md#L188) [Chính sách lưu release upstream](https://github.com/FFmpeg-Builds/FFmpeg-Builds#release-retention-policy)

**Workflow, tác động, độ tin cậy.** Clone mới, chạy CI lại và setup Windows/Linux về sau có thể bị chặn. Cao đối với thiết kế và chính sách lưu. Lần Linux target hiện đã PASS. Chưa xác minh khả dụng Windows trong lần review.

**Khắc phục và regression.** Chọn artifact được giữ theo thời gian hỗ trợ, pin phiên bản và digest, giữ kiểm tra digest trước extract. Nếu dùng bản cuối tháng, xác minh version/source và chạy fixtures trước khi đổi. Kiểm thử clean cache Linux/Windows, kiểm tra 404/mismatch fail rõ ràng. Có thể giữ artifact nội bộ chỉ khi release có vòng đời dài là yêu cầu thực.

**Nguồn gốc.** Rủi ro có từ baseline. `a2dae0f` đổi ngày và digest để khôi phục CI, giữ nguyên cơ chế lấy daily artifact. [Script tại baseline](https://github.com/DaimanBao/looply/blob/d2f64caf769efd0612ef26012370b2176484ebc2/scripts/setup-video-tools.mjs#L10)

### LR-08 · P2 · QA · Thiếu browser smoke trong gate

**Bằng chứng và nguyên nhân.** Workflows Backend và Frontend chạy các suite riêng. Không có bước nào gọi harness CDP. Kịch bản thực tế đi qua app startup, cookie browser, guards, API và Socket.IO. [`.github/workflows/backend-ci.yml:119`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/.github/workflows/backend-ci.yml#L119) [`.github/workflows/frontend-ci.yml:35`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/.github/workflows/frontend-ci.yml#L35) [`frontend/e2e/auth-user.cjs:44`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/auth-user.cjs#L44) [`frontend/e2e/chat-ui.cjs:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/e2e/chat-ui.cjs#L1)

**Workflow, tác động, độ tin cậy.** Recovery, switch identity và realtime regression có thể vượt CI. Cao. Suite Green vẫn có giá trị trong phạm vi từng job.

**Khắc phục và regression.** Đưa một smoke nhỏ vào môi trường test cách ly gồm session restore, Listing save/attach và hai client Chat/Notification. Có deadline, fixture cleanup theo namespace, thu thập lỗi có PII được lọc. Đo flake qua lặp lại cùng commit trước khi coi là merge gate.

**Nguồn gốc.** Có từ baseline. Hai workflow không đổi.

### LR-09 · P2 · Media · Cleanup TEMP phụ thuộc queue rỗng

**Bằng chứng và nguyên nhân.** `AccountCleanup.runOnce` chỉ gọi `media.expired()` nếu claim trả null. CleanupLoop lấy tối đa mười lần mỗi tick. Khi queue luôn có job đủ điều kiện, sweeper TEMP/orphan không được gọi từ nhánh này. [`backend/src/modules/user/deletion/deletion.worker.ts:18`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/user/deletion/deletion.worker.ts#L18) [`backend/src/jobs/cleanup-loop.ts:13`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/jobs/cleanup-loop.ts#L13) [`backend/src/modules/media/media-cleanup.service.ts:28`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/media-cleanup.service.ts#L28) [`backend/src/modules/media/media-cleanup.repository.ts:12`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/media-cleanup.repository.ts#L12)

**Workflow, tác động, độ tin cậy.** Upload bị bỏ hoặc staging/storage commit một phần. TEMP/outstanding cleanup có thể tích lũy khi backlog kéo dài. Cao về schedule, trung bình về tác động trong tải Đồ án 1. Chat có cleanup loop riêng.

**Khắc phục và regression.** Dành một ngân sách sweep bounded định kỳ, tiếp tục fencing/điều kiện reference kiểm tra sau khóa. Test claim liên tục vẫn tiến triển cho TEMP hết hạn; giữ test attach đang chạy và rollback. [`backend/tests/integration/media-lifecycle.test.ts:212`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/media-lifecycle.test.ts#L212)

**Nguồn gốc.** Có từ baseline. Đường sweep và scheduler giữ nguyên.

### LR-10 · P2 · Auth · Refresh nhiều tab thiếu phối hợp phía client

**Bằng chứng và nguyên nhân.** `refreshRequest` chỉ dùng chung subscriber của service trong một SPA. Browser chia cookie giữa tab. Server kiểm tra hash cũ và chỉ cho một winner. Tab thua nhận 401, clear authority và có thể hướng login dù cookie hợp lệ từ tab thắng đã hoặc sắp được cập nhật. [`frontend/src/app/core/auth/session.service.ts:101`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/core/auth/session.service.ts#L101) [`backend/src/modules/auth/session.service.ts:76`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/session.service.ts#L76) [`backend/tests/integration/auth-security.test.ts:113`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/auth-security.test.ts#L113)

**Workflow, tác động, độ tin cậy.** Reload/restore đồng thời hoặc token gần hết hạn nhiều tab làm mất local authority ở một tab. Cao về tính khả dĩ, chưa xác định timing thực tế. Server từ chối token cũ đúng chính sách.

**Khắc phục và regression.** Phối hợp refresh trong các tab cùng origin hoặc phục hồi tường minh với cookie mới sau khi lượt thắng hoàn tất, nếu contract được xác nhận. Tránh replay refresh cũ hay chia sẻ secret. Test hai tab với same cookie, rotation duy nhất, logout không phục hồi ngược quyền.

**Nguồn gốc.** Có từ baseline. Thay đổi riêng cho HTTP 429 không đổi nhánh 401.

### LR-11 · INVESTIGATE · Chat/Notification · DB và socket fan-out

**Bằng chứng và nguyên nhân.** Gateway duyệt toàn bộ `namespace.sockets` và xác thực từng socket để phát Notification hoặc Chat invalidation. Text send gọi `isViewing` trước commit. Presence kiểm callback dùng lookup session qua Prisma client ngoài transaction của send. Khi pool đầy bởi các transaction đang chờ lookup ngoài pool, độ trễ có thể tăng tới timeout. Worker Listing event đọc intents hai lượt, gọi `.some` mỗi intent và thực thi query eligibility/persist theo recipient. [`backend/src/modules/chat/realtime/chat.gateway.ts:118`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/realtime/chat.gateway.ts#L118) [`backend/src/modules/chat/realtime/chat.gateway.ts:146`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/realtime/chat.gateway.ts#L146) [`backend/src/modules/chat/message.service.ts:59`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/message.service.ts#L59) [`backend/src/modules/notification/conversation-presence.ts:38`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/conversation-presence.ts#L38) [`backend/src/modules/notification/notification.worker.ts:31`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification.worker.ts#L31)

**Workflow, tác động, độ tin cậy.** Chat send, read receipt và Listing edit fan-out. Cao với query shape, trung bình với pool saturation và tác động p95. Không có số liệu Open Connection/EXPLAIN/load test.

**Khắc phục và regression.** Đo sockets không liên quan, queue/pool, query count và lock duration. Sau đó cân nhắc index sockets theo user và revalidate từng đích, lookup presence trên transaction có sẵn nếu phù hợp, lookup intent bằng set. Test session bị thu hồi, membership đổi, Block, visibility và burst. Giữ REST resync.

**Nguồn gốc.** Có từ baseline. Refactor giữ gateway, presence và worker.

### LR-12 · INVESTIGATE · Listing/Media · I/O và số query bên trong lock

**Bằng chứng và nguyên nhân.** Manifest save đọc asset và references theo từng media ID sau khi lock. Delivery mở object và đọc metadata/size trong `withVisible`; S3 range có request deadline riêng. Listing có giới hạn số media, nên đã có bound cho số vòng lặp. [`backend/src/modules/media/listing-manifest.service.ts:28`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-manifest.service.ts#L28) [`backend/src/modules/media/listing-manifest.service.ts:99`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-manifest.service.ts#L99) [`backend/src/modules/listing/listing.service.ts:65`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing.service.ts#L65) [`backend/src/modules/media/object-store.ts:184`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/object-store.ts#L184)

**Workflow, tác động, độ tin cậy.** Listing edit và phát video có thể kéo dài lock/giữ pool slot khi storage chậm. Cao về đường query, trung bình về tác động chưa đo.

**Khắc phục và regression.** Đo query count, tổng lock time và p95 với cùng bộ dữ liệu, S3 chậm, cover edit và playback. Batch projection theo media set đã khóa nếu số liệu đáng kể. Giữ thứ tự báo lỗi, expiry, version/fencing và permission check trước khi phát. Test rollback, detached asset còn reference, video range ngắt kết nối và cleanup cạnh tranh.

**Nguồn gốc.** Có từ baseline. Refactor gom post-write availability, giữ đường delivery và vòng lặp manifest.

### LR-13 · INVESTIGATE · Deploy · Backup/restore và account deletion

**Bằng chứng và nguyên nhân.** Yêu cầu User đòi restore cách ly và đối chiếu deletion state độc lập trước khi mở hệ thống. Worker xử lý deletion trong DB/storage hiện tại. Compose mô tả external DB volume và Redis, không có pipeline restore trong snapshot. Docs tự ghi hạ tầng backup/restore chưa triển khai. [`docs/requirements/modules/USER_REQUIREMENTS.md:55`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/docs/requirements/modules/USER_REQUIREMENTS.md#L55) [`backend/src/modules/user/deletion/deletion.worker.ts:38`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/user/deletion/deletion.worker.ts#L38) [`compose.yaml:15`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/compose.yaml#L15)

**Workflow, tác động, độ tin cậy.** Restore production từ backup cũ có thể khôi phục dữ liệu đã xóa nếu quy trình ngoài repo thiếu guard. Cao về chênh lệch trong repo, chưa biết hạ tầng ngoài repo. Đây là gate trước khi vận hành backup/restore production.

**Khắc phục và regression.** Đối chiếu runbook và nguồn deletion state thực tế. Rehearsal trên backup giả trong môi trường cách ly, xác minh fail-closed khi nguồn thiếu, không mở user traffic trước reconciliation.

**Nguồn gốc.** Đã có từ baseline theo requirements và diff liên quan.

### LR-14 · INVESTIGATE · Deploy · Proxy quota và phạm vi realtime một process

**Bằng chứng và nguyên nhân.** Frontend dùng `/api` và dự kiến reverse proxy production. Backend `trust proxy = false`, cả API limiter và Auth Redis limiter chọn IP trực tiếp. Socket registry, presence và listeners là in-process. README đã ghi cần xác định trust proxy khi triển khai. [`frontend/src/app/core/http/api.config.ts:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/core/http/api.config.ts#L3) [`backend/src/app.ts:16`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/app.ts#L16) [`backend/src/modules/auth/http/auth-limit.ts:5`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/http/auth-limit.ts#L5) [`backend/src/modules/chat/realtime/chat.gateway.ts:146`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/realtime/chat.gateway.ts#L146) [`backend/src/modules/notification/conversation-presence.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/conversation-presence.ts#L1) [`backend/README.md:40`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/README.md#L40)

**Workflow, tác động, độ tin cậy.** Nhiều client sau cùng proxy có thể chia quota. Nếu triển khai nhiều instance, realtime/presence có thể thiếu event giữa các process. Cao với cấu trúc, thấp về ảnh hưởng thực khi chưa có topology. Một Backend instance phù hợp Đồ án 1.

**Khắc phục và regression.** Xác minh topology dự kiến và đặt chính sách proxy tin cậy đúng hop. Chỉ mở rộng realtime transport khi có nhu cầu đa instance. Smoke test theo topology thật, xác minh quota độc lập và không chấp nhận header từ hop không được tin.

**Nguồn gốc.** Có từ baseline.

### LR-15 · P3 · Frontend · Notification gọi REST theo từng invalidation

**Bằng chứng và nguyên nhân.** Subject gọi `refresh()` ngay trên mỗi notification event. Mỗi lần thực hiện list và count song song. Revision lọc response muộn nhưng các request trước vẫn tốn quota. Token và reconnect/focus cũng gọi refresh. [`frontend/src/app/features/notification/state/notification.state.ts:32`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/notification/state/notification.state.ts#L32) [`frontend/src/app/features/notification/state/notification.state.ts:88`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/notification/state/notification.state.ts#L88)

**Workflow, tác động, độ tin cậy.** Chat/Listing event burst làm tăng tải API, có thể kéo dài thời gian có kết quả hiển thị. Cao về số request, chưa đo tác động.

**Khắc phục và regression.** Đo burst, cân nhắc tối đa một lượt đang chạy và một lượt follow-up, hoặc gộp cửa sổ ngắn theo identity. Tách feedback toast khỏi coalescing REST. Test cuối cùng list/count đồng bộ khi event đến giữa request, không ghi data qua đổi tài khoản.

**Nguồn gốc.** Có từ baseline. Refactor chỉ bỏ wrapper async chuyển tiếp.

### LR-16 · P3 · Developer experience · Video tools path và hướng dẫn có thể lệch

**Bằng chứng và nguyên nhân.** Setup ghi absolute paths theo destination vào `video.env`, nên đổi vị trí checkout có thể giữ config cũ. Tech Stack ghi một số công cụ khác với hiện trạng, ví dụ `multer` trong khi listing upload là raw staging và manifest không có dependency đó. Hai mục này cùng làm chậm việc tái tạo môi trường. [`scripts/setup-video-tools.mjs:49`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/scripts/setup-video-tools.mjs#L49) [`scripts/setup-video-tools.mjs:66`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/scripts/setup-video-tools.mjs#L66) [`docs/TECH_STACK.md:19`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/docs/TECH_STACK.md#L19) [`backend/src/modules/media/listing-staging.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-staging.ts#L1) [`backend/package.json:19`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/package.json#L19)

**Workflow, tác động, độ tin cậy.** Setup Windows/Linux, chẩn đoán lỗi video và onboarding. Cao về mismatch và path, chưa chạy relocation.

**Khắc phục và regression.** Gắn hướng dẫn kiểm executable path/version vào preflight local, cập nhật tài liệu sở hữu cấu hình theo lệnh đang chạy. Test setup sau đổi thư mục và clean checkout. Giữ checksum kiểm trước extract.

**Nguồn gốc.** Có từ baseline. Target cải thiện thông báo HTTP và pin mới, giữ absolute paths.

### LR-17 · INVESTIGATE · Dependencies và dữ liệu audit cũ

**Bằng chứng và nguyên nhân.** Hai lockfile giữ nguyên, audit cũ nêu graph transitive của Prisma và Angular CLI. Run hiện tại xác minh npm ci và phiên bản Prisma. Chưa có kết quả advisory scan mới hoặc phân tích reachability của các đường được nhắc tới. [`backend/package-lock.json:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/package-lock.json#L1) [`frontend/package-lock.json:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/package-lock.json#L1) [`docs/CODEBASE_AUDIT.md:195`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/docs/CODEBASE_AUDIT.md#L195) [`.github/workflows/backend-ci.yml:72`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/.github/workflows/backend-ci.yml#L72)

**Workflow, tác động, độ tin cậy.** Build tooling và dependency packaging. Cao về nguồn dữ liệu hiện có, thấp về rủi ro runtime cụ thể.

**Khắc phục và regression.** Rescan lock graph có phân biệt production/dev và kiểm artifact đóng gói rồi mới quyết định update tương thích. Khi đổi package chạy Prisma validate/generate, migration, video regression và Angular build/unit. Không suy ra dependency có thể bỏ chỉ từ tìm import.

**Nguồn gốc.** Graph không đổi từ baseline, tình trạng advisory mới chưa xác minh.

## 12. So sánh trước và sau refactoring

Dải commit có hai thay đổi sau baseline. `868ab2c` thực hiện simplification và session recovery. `a2dae0f` đổi FFmpeg artifact/digest và thông báo lỗi download. Toàn dải 107 file, +2.261/−1.435 dòng gồm tài liệu mới. Riêng Backend `src` thay 70 file, +861/−1.087. Frontend `src` thay 21 file, +237/−298. Backend tests và E2E thay 7 file, +140/−37. Chênh lệch dòng là mô tả diff. Chất lượng được đánh giá từ thay đổi đường thực thi.

| Trước | Sau | Kết luận |
| --- | --- | --- |
| Nhiều route nối validation middleware; một số controller phải đọc lại dữ liệu từ locals | `validatedHandler` nối schema với callback có kiểu. Raw upload còn một prevalidation trước đọc bytes | Trace ngắn hơn và giữ validation ở trust boundary. Shared `validateRequest` vẫn có vai trò riêng. Khi nhiều phần input đồng thời invalid, tổng số issue có thể khác do parse gộp. Giữ status/code/path contract trong regression. [`backend/src/shared/middleware/validate-request.ts:6`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/shared/middleware/validate-request.ts#L6) [`backend/src/modules/chat/chat.routes.ts:24`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/chat.routes.ts#L24) |
| Auth services nằm ở thư mục con theo tác vụ và caller dựng reauth binding | Services Auth phẳng hơn, Redis adapter cấp/consume proof theo operation, User gọi cổng hẹp | Giảm indirection và giữ phụ thuộc Auth → proof tập trung. [`backend/src/modules/auth/credential.service.ts:139`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/credential.service.ts#L139) [`backend/src/modules/auth/redis/ephemeral-auth.ts:78`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/redis/ephemeral-auth.ts#L78) |
| Listing follow/chat repository nhỏ và logic codec lặp | Gộp truy cập cùng aggregate, dùng chung wire codec và giữ schema theo scope | Boundary dễ tìm hơn. Cursor wire compatibility có test. Rủi ro trang hết sớm còn tồn tại. [`backend/src/modules/listing/listing.repository.ts:25`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing.repository.ts#L25) [`backend/src/modules/listing/listing-cursor-codec.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/listing/listing-cursor-codec.ts#L1) |
| Message/Proposal dùng flag ghi từ transaction callback | Trả result cùng `created/changed`, chỉ emit sau resolve transaction | Dễ nhận ra replay không emit, giữ outbox và fencing. [`backend/src/modules/chat/message.service.ts:25`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/message.service.ts#L25) [`backend/src/modules/chat/proposal.service.ts:24`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/proposal.service.ts#L24) |
| DiscoverySource gồm closure/defer/tap và nhiều cờ | Nguồn là query/scope cụ thể, cursor có ba trạng thái | Hủy request và retry dễ theo dõi. Shared store vẫn phụ thuộc follow-state cho identity, có thể giảm khi thật sự cần. [`frontend/src/app/features/listing/state/discovery.store.ts:13`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/listing/state/discovery.store.ts#L13) |
| Refresh 429 xóa local session, không có retry từ Login về deep link theo cách hiện nay | Giữ session trên 429, helper chọn route chung và test recovery cho Login | Tốt hơn cho HTTP recovery. Cần sửa consumer Socket.IO LR-01. [`frontend/src/app/core/auth/session.service.ts:117`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/core/auth/session.service.ts#L117) [`frontend/src/app/app.ts:29`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/app.ts#L29) |
| Upload image/video lặp bước cuối, media draft dùng non-null assertion | Dùng chung finalization, draft check trước lấy ID | Giảm drift tại điểm có security invariant. Chưa có lợi ích đo được cho transaction delivery. [`backend/src/modules/media/listing-upload.service.ts:73`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/media/listing-upload.service.ts#L73) [`frontend/src/app/features/media/state/media-draft.ts:185`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/media/state/media-draft.ts#L185) |

Một số điểm của audit cũ đã được xử lý hoặc thu hẹp. F06 (upload finalization) và F08 (wire codec) có bằng chứng thay đổi. F09 giảm gọi `me()` sau khi Inbox đã biết userId, nhưng cùng một identity đang tải lần đầu vẫn có thể khởi động nhiều lookup. F04/F14 về wording trong Engineering Guidelines không còn đúng nguyên trạng. Tài liệu hiện tại đã ghi kiểm tra server-side session, tách quota và theo convention hai spaces, comment tiếng Việt. F01/F02, F05, F07, F11 và phần môi trường vận hành vẫn còn được xác nhận hoặc cần đo như mục 11. [`frontend/src/app/features/chat/state/inbox.state.ts:77`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/features/chat/state/inbox.state.ts#L77) [`docs/ENGINEERING_GUIDELINES.md:35`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/docs/ENGINEERING_GUIDELINES.md#L35) [`docs/ENGINEERING_GUIDELINES.md:89`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/docs/ENGINEERING_GUIDELINES.md#L89) [`docs/REFACTORING_REPORT.md:54`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/docs/REFACTORING_REPORT.md#L54)

## 13. Các phần nên giữ

### LR-K1 · KEEP · Auth · Session và one-use proof

**Bằng chứng, lý do và tác động.** Refresh hash rotation có điều kiện, bearer kiểm tra DB, proof bind operation/session và Redis fail-closed bảo vệ login, reset, đổi credential và revoke. Cao qua code và test. **Khuyến nghị và test.** Giữ quyền, expiry và one-use khi thay retry của client. Chạy test winner, revoked bearer và OTP one-use. **Baseline.** Cơ chế có từ trước, cổng proof được gom sau refactor. [`backend/src/modules/auth/session.service.ts:37`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/session.service.ts#L37) [`backend/src/modules/auth/redis/ephemeral-auth.ts:78`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/auth/redis/ephemeral-auth.ts#L78) [`backend/tests/integration/auth-security.test.ts:113`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/auth-security.test.ts#L113) [`backend/tests/integration/auth-security.test.ts:223`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/auth-security.test.ts#L223)

### LR-K2 · KEEP · Database/Media/Chat · Lock, snapshot và fencing

**Bằng chứng, lý do và tác động.** Đọc lại dưới khóa cùng unique constraints, Listing cycle/version, Media TEMP attach/cleanup, Chat snapshot version và outbox attempt fencing bảo vệ invariant qua race hoặc retry. Cao. **Khuyến nghị và test.** Đo trước khi giảm query, giữ rollback và retry safety. Dùng test concurrency thực cho media attach, proposal accept và stale lease. **Baseline.** Cơ chế đã tồn tại, refactor làm đường return/finalize rõ hơn. [`backend/src/shared/database/locks.ts:3`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/shared/database/locks.ts#L3) [`backend/src/modules/chat/proposal.service.ts:79`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/proposal.service.ts#L79) [`backend/src/modules/chat/chat.repository.ts:46`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/chat/chat.repository.ts#L46) [`backend/src/modules/notification/notification-outbox.repository.ts:187`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification-outbox.repository.ts#L187) [`backend/tests/integration/media-lifecycle.test.ts:212`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/media-lifecycle.test.ts#L212)

### LR-K3 · KEEP · Notification/Reminder · Ranh giới trạng thái riêng

**Bằng chứng, lý do và tác động.** Notification read boundary độc lập read cursor Chat. Reminder chỉ trả mã field và lease mỗi AuthSession, không tạo outbox. Cao. **Khuyến nghị và test.** Giữ separation, run test stale read/read-all, concurrent presentation, refresh/logout và Redis 503. **Baseline.** Cơ chế đã có, refactor nén code Reminder tương đương. [`backend/src/modules/notification/notification.service.ts:57`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/notification/notification.service.ts#L57) [`backend/src/modules/reminder/reminder.service.ts:34`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/src/modules/reminder/reminder.service.ts#L34) [`backend/tests/integration/notification-module.test.ts:120`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/notification-module.test.ts#L120) [`backend/tests/integration/reminder-module.test.ts:48`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/reminder-module.test.ts#L48)

### LR-K4 · KEEP · Test isolation · Guard theo kết nối thật

**Bằng chứng, lý do và tác động.** Helper từ chối URL ngoài test, xác minh `current_database()`, dùng namespace Redis riêng và cleanup theo namespace. CI xác minh DB trước migrate. Cao qua source và job check. **Khuyến nghị và test.** Dùng lại cùng cơ chế cho browser smoke, giữ các negative tests và test Redis DB thật. **Baseline.** Các guard có trước refactor. [`backend/tests/helpers/test-database.ts:5`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/helpers/test-database.ts#L5) [`backend/tests/helpers/auth-fixture.ts:19`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/helpers/auth-fixture.ts#L19) [`backend/tests/integration/database-safety.test.ts:1`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/backend/tests/integration/database-safety.test.ts#L1) [`.github/workflows/backend-ci.yml:88`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/.github/workflows/backend-ci.yml#L88)

## 14. Phần phức tạp còn có thể giảm

- **Đã có nguyên nhân cụ thể.** Last-ID + revision làm mất ngữ nghĩa invalidation theo Conversation. Sửa tại nguồn trước khi tạo framework event. ProfileStore có thể giữ một identity tag thay cho thêm cache layer. Xem LR-02 và LR-05.
- **Chỉ tối ưu sau đo.** Gateway broadcast fan-out, outbox fan-out, manifest queries, storage dưới khóa và Notification REST burst. Ưu tiên batch nhỏ, set lookup và coalescing sát nơi có giá trị. Xem LR-11, LR-12 và LR-15.
- **Giữ complexity bắt buộc.** Public projection/DTO, HTTP schema, lock order, transaction, pending-deletion gates, snapshot, lease/receipt, TEMP recovery và range reads. Tránh tăng tính tổng quát bằng generic repository hoặc shared store cho các feature có lifecycle khác nhau.
- **Dead code và dependencies.** HomePage và styles chuyên biệt đã bị loại bỏ, route root dùng Discovery. Không xác nhận thêm dependency dư thừa chỉ dựa trên static imports vì CLI, native modules, test tools và generated code xuất hiện trong đường build. [`frontend/src/app/app.routes.ts:25`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/src/app/app.routes.ts#L25) [`frontend/package.json:11`](https://github.com/DaimanBao/looply/blob/a2dae0f16687ed6a3f2f9461cdad3d73cc7a3592/frontend/package.json#L11)

## 15. Thứ tự sửa lỗi và tối ưu

| Thứ tự | Việc | Tiêu chí đóng |
| ---: | --- | --- |
| 1 | LR-01, LR-02 | Chat tự phục hồi khi quota qua, session state thống nhất, burst xen kẽ không mất cập nhật hội thoại. Test mới chạy cùng existing contract. |
| 2 | LR-03, LR-05, LR-10 | Discovery tiếp tục khi row biến mất, private profile gắn đúng identity, cross-tab refresh được xác nhận bằng browser test và có UX phục hồi. |
| 3 | LR-04, LR-06, LR-09 | Redis tự phục hồi hoặc có cơ chế vận hành quan sát được, retry có telemetry, sweeper tiến triển khi backlog kéo dài. |
| 4 | LR-07, LR-08 | CI cold run dùng artifact có retention đã kiểm chứng, bộ browser smoke cách ly tái lập. |
| 5 | LR-11, LR-12, LR-15 | Thu baseline query count, timings, pool wait, burst và p95. Chỉ đổi các điểm có bottleneck xác nhận. |
| Trước deploy | LR-13, LR-14, LR-17 | Chốt restore deletion, topology và kiểm advisory trên graph thực tế. LR-16 xử lý khi cập nhật hướng dẫn môi trường. |

## 16. Kết quả kiểm chứng

| Kiểm tra | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Target/baseline/diff | **PASS** | Ref GitHub khớp HEAD, baseline là ancestor, `git diff --check d2f64caf HEAD` exit 0, clone sạch. |
| Chỉ mục source | **PASS** | Đọc 507 file text trong phạm vi. Kiểm tra import tương đối bằng scan tĩnh trên 240 file ứng dụng TypeScript không gồm spec, không tìm thấy relative import unresolved ngoài generated và không phát hiện chu trình trong đồ thị đo. Phép quét dùng pattern, không thay thế compiler hoặc phân tích DI/dynamic imports. |
| JavaScript harness/tool | **PASS** | Node v24.22.2, `node --check` cho 12 file CJS/MJS, gồm 10 browser file, script OTP CLI và setup video. |
| JSON cấu hình, manifests, lockfile, contract | **PASS** | Node JSON parser cho 11 file JSON và lexical normalization cho 3 frontend tsconfig JSONC, loại editor metadata. Typecheck CI xác minh tsconfig trên đường compiler thật. |
| Hai lần parse thăm dò | **FAIL** | JSON thuần từ chối 3 tsconfig có comments. Windows PowerShell `ConvertFrom-Json` từ chối 2 file JSON có key rỗng thuộc lockfile. Đã kiểm lại với parser/định dạng phù hợp, đây là hạn chế của lệnh kiểm thăm dò. |
| Backend Actions trên target | **PASS** | Job `140511389356`, run `46000729962`. npm ci, FFmpeg checksum, Prisma versions/validate/generate, guard isolated DB, migrations, unit, API, integration, cả hai typecheck, build đều step success. [Backend CI](https://github.com/DaimanBao/looply/actions/runs/46000729962/job/140511389356) |
| Frontend Actions trên target | **PASS** | Job `140511389489`, run `46000729955`. npm ci, Angular template/source typecheck, test typecheck, unit/component và production build đều step success. [Frontend CI](https://github.com/DaimanBao/looply/actions/runs/46000729955/job/140511389489) |
| HEAD query ban đầu từ shell sandbox | **BLOCKED**, đã vượt qua | Network sandbox từ chối GitHub. Read-only Git ls-remote và clone tạm với quyền được cấp thành công. |
| Local API/DB integration, migration và seed | **NOT RUN** | Không xác minh DB/Redis local cách ly trong lần review. Tận dụng CI cố định theo SHA cho các bước có ghi. |
| Fresh-install unit/build và Prisma local | **NOT RUN** | Dùng job CI đã xác minh, không cài dependencies hoặc sinh artifact vào checkout. |
| Browser regression thật | **NOT RUN** | Harness kiểm cú pháp và một số assertions được đọc. Hai workflow target không chạy browser. |
| Benchmark, query plans, Redis chaos, credentials/provider thật, S3, Windows FFmpeg runtime, advisory scan mới | **NOT RUN** | Chưa có bằng chứng chạy trong lần review. Các giới hạn được phản ánh trong findings. |

## 17. Giới hạn và phần chưa thẩm định

- Các file đánh dấu **I** ở Phụ lục A đã được lập chỉ mục. Điều kiện và assertions trong từng file I chưa được thẩm định thủ công. Nhiều template/SCSS, DTO/validators phụ, test constraint catalogs, fixtures và provision helper chỉ có mức I. File mức C vẫn có nhánh ngoài đường dẫn được đối chiếu.
- Không duyệt toàn bộ trường dữ liệu của OpenAPI so với từng controller, toàn bộ entries của hai lockfile hoặc từng biến môi trường theo matrix đầy đủ. Parse và diff schema giúp xác định bề mặt cấu trúc.
- Không có xác minh Browser runtime, tốc độ trên dataset đại diện, S3/OTP provider production, proxy topology thực, backup/restore hay tình trạng FFmpeg Windows. Những điểm có thể kết luận tĩnh được tách khỏi đánh giá môi trường.
- Không thêm test hoặc sửa source, dependencies, migration, DB hoặc CI. Không commit/push/PR. Không dùng báo cáo audit cũ để thay thế cho bằng chứng target.

## 18. Đánh giá kỹ thuật cuối cùng

Looply phù hợp với Modular Monolith cho Đồ án 1. Nhiều bất biến nằm đúng ở DB và service, nhất là refresh rotation, ownership, message idempotency, proposal lifecycle, attachment và delivery. Frontend có ranh giới Angular feature/state đủ rõ, với revision guards và test race ở các luồng quan trọng. Refactor giảm số bước cần truy vết mà vẫn giữ những cơ chế chống race đắt công nhất. Phần cần củng cố là hành vi qua ranh giới phiên, realtime và vận hành, cùng khả năng kiểm tra chúng lặp lại.

Trong phần đã thẩm định, chưa có bằng chứng cho P0/P1. Điều đó chỉ giới hạn theo snapshot và phạm vi đọc/kiểm chứng đã báo cáo. Chưa thể kết luận đạt coverage toàn bộ của cuộc review.

## 19. Đánh giá merge readiness

**HOLD** để đóng LR-01 và LR-02 và xác nhận hai hồi quy bằng runtime tests trên test stack cách ly, sau đó kiểm tra hai CI jobs đúng SHA mới. Với lỗi Listing LR-03 và cache LR-05, quyết định có hoãn hay không dựa vào regression test xác định và luồng Đồ án 1 cần demo. LR-07 cần kế hoạch giữ artifact chạy lại được. LR-13/LR-14 là điều kiện trước khi đưa vào topology vận hành tương ứng.

**Review completion PARTIAL.** Bản báo cáo là tài liệu hợp nhất của lần review này. Hai workflow target đã PASS, file inventory hoàn chỉnh trong scope đã xác định, một phần review logic từng file và xác minh qua browser còn thiếu theo mục 17.

## Phụ lục A. Inventory theo file

Danh sách lấy từ target SHA. **C** đánh dấu file được dùng cho truy vết và bằng chứng cụ thể trong báo cáo. **I** đánh dấu file đã đọc tự động và lập chỉ mục. Có **144 file mức C** và **363 file mức I**. Số dòng là số dòng text sau khi bỏ trailing whitespace ở cuối file, dùng để định vị quy mô phạm vi.

<details>
<summary>Cấu hình, CI, manifests và script (26 file)</summary>

- **I** · `.env.example` · 4 dòng
- **C** · `.github/workflows/backend-ci.yml` · 135 dòng
- **C** · `.github/workflows/frontend-ci.yml` · 51 dòng
- **I** · `AGENTS.md` · 108 dòng
- **I** · `README.md` · 1 dòng
- **I** · `backend/.env.example` · 60 dòng
- **C** · `backend/README.md` · 272 dòng
- **C** · `backend/package-lock.json` · 6932 dòng
- **C** · `backend/package.json` · 57 dòng
- **I** · `backend/prisma7.config.ts` · 15 dòng
- **I** · `backend/scripts/inspect-otp.cjs` · 40 dòng
- **I** · `backend/skills-lock.json` · 71 dòng
- **I** · `backend/tsconfig.json` · 15 dòng
- **C** · `backend/vitest.api.config.ts` · 5 dòng
- **C** · `backend/vitest.config.ts` · 14 dòng
- **C** · `backend/vitest.integration.config.ts` · 9 dòng
- **C** · `compose.yaml` · 35 dòng
- **I** · `frontend/README.md` · 329 dòng
- **I** · `frontend/angular.json` · 79 dòng
- **C** · `frontend/package-lock.json` · 8832 dòng
- **C** · `frontend/package.json` · 33 dòng
- **I** · `frontend/proxy.conf.json` · 13 dòng
- **I** · `frontend/tsconfig.app.json` · 15 dòng
- **C** · `frontend/tsconfig.json` · 33 dòng
- **I** · `frontend/tsconfig.spec.json` · 15 dòng
- **C** · `scripts/setup-video-tools.mjs` · 84 dòng

</details>

<details>
<summary>Prisma · schema, migrations và seed (10 file)</summary>

- **C** · `backend/prisma/migrations/0001_init/migration.sql` · 899 dòng
- **C** · `backend/prisma/migrations/0002_fix_media_duration/migration.sql` · 19 dòng
- **C** · `backend/prisma/migrations/0003_reject_nan_prices/migration.sql` · 61 dòng
- **C** · `backend/prisma/migrations/0004_auth_user_preparation/migration.sql` · 55 dòng
- **C** · `backend/prisma/migrations/0005_listing_media_preparation/migration.sql` · 36 dòng
- **C** · `backend/prisma/migrations/0006_chat_module/migration.sql` · 40 dòng
- **C** · `backend/prisma/migrations/0007_chat_reservation_version/migration.sql` · 3 dòng
- **I** · `backend/prisma/migrations/migration_lock.toml` · 3 dòng
- **C** · `backend/prisma/schema.prisma` · 498 dòng
- **C** · `backend/prisma/seed.ts` · 24 dòng

</details>

<details>
<summary>Backend · hạ tầng và shared (45 file)</summary>

- **C** · `backend/src/app.spec.ts` · 26 dòng
- **C** · `backend/src/app.ts` · 30 dòng
- **C** · `backend/src/bootstrap.ts` · 61 dòng
- **C** · `backend/src/config/auth-config.ts` · 89 dòng
- **C** · `backend/src/config/database-url.ts` · 29 dòng
- **I** · `backend/src/config/environment.schema.ts` · 56 dòng
- **I** · `backend/src/config/environment.spec.ts` · 94 dòng
- **I** · `backend/src/config/environment.ts` · 51 dòng
- **I** · `backend/src/development/README.md` · 28 dòng
- **I** · `backend/src/development/otp-inspector.config.ts` · 29 dòng
- **I** · `backend/src/development/otp-inspector.reader.ts` · 49 dòng
- **I** · `backend/src/development/otp-inspector.spec.ts` · 165 dòng
- **I** · `backend/src/development/otp-inspector.ts` · 83 dòng
- **C** · `backend/src/features.ts` · 156 dòng
- **C** · `backend/src/jobs/cleanup-loop.ts` · 38 dòng
- **I** · `backend/src/jobs/cleanup.repository.ts` · 68 dòng
- **I** · `backend/src/jobs/index.ts` · 2 dòng
- **I** · `backend/src/routes/health.controller.ts` · 6 dòng
- **I** · `backend/src/routes/health.routes.ts` · 9 dòng
- **I** · `backend/src/runtime/server-runtime.spec.ts` · 189 dòng
- **C** · `backend/src/runtime/server-runtime.ts` · 129 dòng
- **I** · `backend/src/server.ts` · 68 dòng
- **C** · `backend/src/shared/database/locks.ts` · 8 dòng
- **I** · `backend/src/shared/database/prisma.spec.ts` · 26 dòng
- **I** · `backend/src/shared/database/prisma.ts` · 20 dòng
- **I** · `backend/src/shared/errors/app-error.ts` · 14 dòng
- **I** · `backend/src/shared/errors/normalize-error.spec.ts` · 58 dòng
- **I** · `backend/src/shared/errors/normalize-error.ts` · 47 dòng
- **I** · `backend/src/shared/http/decimal.ts` · 8 dòng
- **I** · `backend/src/shared/http/http-contracts.spec.ts` · 53 dòng
- **I** · `backend/src/shared/http/openapi.spec.ts` · 210 dòng
- **I** · `backend/src/shared/http/pagination.ts` · 26 dòng
- **I** · `backend/src/shared/logger/logger.spec.ts` · 51 dòng
- **C** · `backend/src/shared/logger/logger.ts` · 75 dòng
- **I** · `backend/src/shared/middleware/cors.ts` · 18 dòng
- **C** · `backend/src/shared/middleware/error-handler.ts` · 33 dòng
- **I** · `backend/src/shared/middleware/no-store.ts` · 7 dòng
- **I** · `backend/src/shared/middleware/not-found.ts` · 7 dòng
- **I** · `backend/src/shared/middleware/rate-limit-handler.ts` · 7 dòng
- **C** · `backend/src/shared/middleware/rate-limit.ts` · 14 dòng
- **I** · `backend/src/shared/middleware/request-id.ts` · 12 dòng
- **I** · `backend/src/shared/middleware/request-logger.ts` · 17 dòng
- **C** · `backend/src/shared/middleware/validate-request.ts` · 41 dòng
- **I** · `backend/src/shared/types/authenticated-user.ts` · 3 dòng
- **I** · `backend/src/shared/types/request-context.ts` · 15 dòng

</details>

<details>
<summary>Backend · auth (27 file)</summary>

- **I** · `backend/src/modules/auth/auth.errors.ts` · 18 dòng
- **I** · `backend/src/modules/auth/auth.module.ts` · 98 dòng
- **I** · `backend/src/modules/auth/auth.repository.ts` · 182 dòng
- **C** · `backend/src/modules/auth/auth.routes.ts` · 35 dòng
- **I** · `backend/src/modules/auth/auth.schema.ts` · 59 dòng
- **I** · `backend/src/modules/auth/auth.types.ts` · 47 dòng
- **C** · `backend/src/modules/auth/credential.service.ts` · 142 dòng
- **C** · `backend/src/modules/auth/http/auth-limit.ts` · 18 dòng
- **I** · `backend/src/modules/auth/http/auth.controller.ts` · 130 dòng
- **C** · `backend/src/modules/auth/http/auth.cookies.ts` · 43 dòng
- **I** · `backend/src/modules/auth/http/auth.middleware.ts` · 31 dòng
- **C** · `backend/src/modules/auth/http/cookie-origin.ts` · 10 dòng
- **C** · `backend/src/modules/auth/identity.service.ts` · 176 dòng
- **I** · `backend/src/modules/auth/index.ts` · 9 dòng
- **I** · `backend/src/modules/auth/otp.service.ts` · 81 dòng
- **I** · `backend/src/modules/auth/providers/google-verifier.spec.ts` · 72 dòng
- **I** · `backend/src/modules/auth/providers/google-verifier.ts` · 39 dòng
- **I** · `backend/src/modules/auth/providers/message-provider.spec.ts` · 36 dòng
- **I** · `backend/src/modules/auth/providers/message-provider.ts` · 49 dòng
- **C** · `backend/src/modules/auth/redis/ephemeral-auth.ts` · 98 dòng
- **I** · `backend/src/modules/auth/redis/otp-scripts.ts` · 32 dòng
- **C** · `backend/src/modules/auth/redis/redis-store.ts` · 52 dòng
- **I** · `backend/src/modules/auth/security/access-tokens.ts` · 46 dòng
- **I** · `backend/src/modules/auth/security/password.ts` · 62 dòng
- **I** · `backend/src/modules/auth/security/random.ts` · 14 dòng
- **I** · `backend/src/modules/auth/security/security.spec.ts` · 102 dòng
- **C** · `backend/src/modules/auth/session.service.ts` · 125 dòng

</details>

<details>
<summary>Backend · chat (17 file)</summary>

- **C** · `backend/src/modules/chat/chat-access.ts` · 53 dòng
- **I** · `backend/src/modules/chat/chat-events.ts` · 14 dòng
- **I** · `backend/src/modules/chat/chat-policy.spec.ts` · 48 dòng
- **I** · `backend/src/modules/chat/chat-policy.ts` · 59 dòng
- **I** · `backend/src/modules/chat/chat-retention.service.ts` · 118 dòng
- **I** · `backend/src/modules/chat/chat.controller.ts` · 152 dòng
- **I** · `backend/src/modules/chat/chat.dto.ts` · 93 dòng
- **I** · `backend/src/modules/chat/chat.module.ts` · 37 dòng
- **C** · `backend/src/modules/chat/chat.repository.ts` · 368 dòng
- **C** · `backend/src/modules/chat/chat.routes.ts` · 34 dòng
- **I** · `backend/src/modules/chat/chat.schema.ts` · 48 dòng
- **I** · `backend/src/modules/chat/chat.validation.ts` · 12 dòng
- **C** · `backend/src/modules/chat/conversation.service.ts` · 118 dòng
- **I** · `backend/src/modules/chat/index.ts` · 2 dòng
- **C** · `backend/src/modules/chat/message.service.ts` · 169 dòng
- **C** · `backend/src/modules/chat/proposal.service.ts` · 280 dòng
- **C** · `backend/src/modules/chat/realtime/chat.gateway.ts` · 184 dòng

</details>

<details>
<summary>Backend · listing (22 file)</summary>

- **I** · `backend/src/modules/listing/index.ts` · 1 dòng
- **I** · `backend/src/modules/listing/listing-chat.service.ts` · 18 dòng
- **C** · `backend/src/modules/listing/listing-cursor-codec.ts` · 26 dòng
- **C** · `backend/src/modules/listing/listing-cursor.spec.ts` · 83 dòng
- **I** · `backend/src/modules/listing/listing-cursor.ts` · 61 dòng
- **C** · `backend/src/modules/listing/listing-discovery-cursor.spec.ts` · 136 dòng
- **I** · `backend/src/modules/listing/listing-discovery-cursor.ts` · 116 dòng
- **I** · `backend/src/modules/listing/listing-discovery.controller.ts` · 60 dòng
- **C** · `backend/src/modules/listing/listing-discovery.repository.ts` · 124 dòng
- **I** · `backend/src/modules/listing/listing-discovery.routes.ts` · 21 dòng
- **I** · `backend/src/modules/listing/listing-discovery.schema.spec.ts` · 50 dòng
- **I** · `backend/src/modules/listing/listing-discovery.schema.ts` · 80 dòng
- **C** · `backend/src/modules/listing/listing-discovery.service.ts` · 95 dòng
- **C** · `backend/src/modules/listing/listing-follow.service.ts` · 44 dòng
- **I** · `backend/src/modules/listing/listing-search.ts` · 10 dòng
- **I** · `backend/src/modules/listing/listing.controller.ts` · 107 dòng
- **I** · `backend/src/modules/listing/listing.dto.ts` · 51 dòng
- **C** · `backend/src/modules/listing/listing.repository.ts` · 181 dòng
- **I** · `backend/src/modules/listing/listing.routes.ts` · 25 dòng
- **I** · `backend/src/modules/listing/listing.schema.spec.ts` · 61 dòng
- **I** · `backend/src/modules/listing/listing.schema.ts` · 108 dòng
- **C** · `backend/src/modules/listing/listing.service.ts` · 306 dòng

</details>

<details>
<summary>Backend · media (30 file)</summary>

- **I** · `backend/src/modules/media/avatar-image.ts` · 25 dòng
- **I** · `backend/src/modules/media/avatar-media.service.ts` · 47 dòng
- **I** · `backend/src/modules/media/chat-media.repository.ts` · 96 dòng
- **I** · `backend/src/modules/media/chat-media.service.ts` · 223 dòng
- **I** · `backend/src/modules/media/index.ts` · 9 dòng
- **I** · `backend/src/modules/media/listing-image.spec.ts` · 50 dòng
- **I** · `backend/src/modules/media/listing-image.ts` · 64 dòng
- **C** · `backend/src/modules/media/listing-manifest.service.ts` · 174 dòng
- **I** · `backend/src/modules/media/listing-media.repository.ts` · 143 dòng
- **I** · `backend/src/modules/media/listing-media.service.ts` · 284 dòng
- **C** · `backend/src/modules/media/listing-staging.ts` · 114 dòng
- **C** · `backend/src/modules/media/listing-upload.controller.ts` · 35 dòng
- **I** · `backend/src/modules/media/listing-upload.routes.ts` · 18 dòng
- **C** · `backend/src/modules/media/listing-upload.service.ts` · 106 dòng
- **I** · `backend/src/modules/media/listing-video.spec.ts` · 190 dòng
- **I** · `backend/src/modules/media/listing-video.ts` · 258 dòng
- **I** · `backend/src/modules/media/media-cleanup-event.ts` · 27 dòng
- **C** · `backend/src/modules/media/media-cleanup.repository.ts` · 200 dòng
- **I** · `backend/src/modules/media/media-cleanup.service.spec.ts` · 50 dòng
- **C** · `backend/src/modules/media/media-cleanup.service.ts` · 57 dòng
- **I** · `backend/src/modules/media/media-object-keys.ts` · 35 dòng
- **I** · `backend/src/modules/media/media-orphan-recovery.service.spec.ts` · 52 dòng
- **C** · `backend/src/modules/media/media-orphan-recovery.service.ts` · 53 dòng
- **I** · `backend/src/modules/media/media.repository.ts` · 65 dòng
- **I** · `backend/src/modules/media/object-store.spec.ts` · 133 dòng
- **C** · `backend/src/modules/media/object-store.ts` · 226 dòng
- **C** · `backend/src/modules/media/video-config.ts` · 18 dòng
- **C** · `backend/src/modules/media/video-process.ts` · 61 dòng
- **I** · `backend/src/modules/media/video-range.spec.ts` · 32 dòng
- **I** · `backend/src/modules/media/video-range.ts` · 27 dòng

</details>

<details>
<summary>Backend · notification (12 file)</summary>

- **C** · `backend/src/modules/notification/conversation-presence.ts` · 62 dòng
- **I** · `backend/src/modules/notification/index.ts` · 25 dòng
- **C** · `backend/src/modules/notification/notification-outbox.repository.ts` · 215 dòng
- **C** · `backend/src/modules/notification/notification-source.service.ts` · 115 dòng
- **I** · `backend/src/modules/notification/notification.controller.ts` · 55 dòng
- **C** · `backend/src/modules/notification/notification.events.ts` · 16 dòng
- **I** · `backend/src/modules/notification/notification.repository.ts` · 87 dòng
- **I** · `backend/src/modules/notification/notification.routes.ts` · 20 dòng
- **I** · `backend/src/modules/notification/notification.schema.ts` · 30 dòng
- **C** · `backend/src/modules/notification/notification.service.ts` · 112 dòng
- **I** · `backend/src/modules/notification/notification.spec.ts` · 59 dòng
- **C** · `backend/src/modules/notification/notification.worker.ts` · 66 dòng

</details>

<details>
<summary>Backend · reminder (5 file)</summary>

- **I** · `backend/src/modules/reminder/index.ts` · 16 dòng
- **I** · `backend/src/modules/reminder/reminder.controller.ts` · 21 dòng
- **I** · `backend/src/modules/reminder/reminder.routes.ts` · 16 dòng
- **C** · `backend/src/modules/reminder/reminder.service.ts` · 53 dòng
- **C** · `backend/src/modules/reminder/reminder.spec.ts` · 41 dòng

</details>

<details>
<summary>Backend · user (17 file)</summary>

- **I** · `backend/src/modules/user/avatar.routes.ts` · 22 dòng
- **C** · `backend/src/modules/user/avatar.service.ts` · 50 dòng
- **I** · `backend/src/modules/user/deletion/deletion.controller.ts` · 26 dòng
- **I** · `backend/src/modules/user/deletion/deletion.repository.ts` · 138 dòng
- **I** · `backend/src/modules/user/deletion/deletion.routes.ts` · 15 dòng
- **C** · `backend/src/modules/user/deletion/deletion.service.ts` · 34 dòng
- **C** · `backend/src/modules/user/deletion/deletion.worker.ts` · 75 dòng
- **I** · `backend/src/modules/user/http/avatar.controller.ts` · 29 dòng
- **I** · `backend/src/modules/user/http/avatar.middleware.ts` · 11 dòng
- **I** · `backend/src/modules/user/http/user.controller.ts` · 115 dòng
- **I** · `backend/src/modules/user/index.ts` · 3 dòng
- **I** · `backend/src/modules/user/province-catalog.ts` · 51 dòng
- **I** · `backend/src/modules/user/user.repository.ts` · 184 dòng
- **I** · `backend/src/modules/user/user.routes.ts` · 32 dòng
- **I** · `backend/src/modules/user/user.schema.ts` · 22 dòng
- **C** · `backend/src/modules/user/user.service.ts` · 176 dòng
- **I** · `backend/src/modules/user/username.ts` · 6 dòng

</details>

<details>
<summary>Backend · test API, integration và fixtures (49 file)</summary>

- **C** · `backend/tests/api/core.test.ts` · 258 dòng
- **I** · `backend/tests/fixtures/video/README.md` · 13 dòng
- **C** · `backend/tests/helpers/auth-fixture.ts` · 241 dòng
- **I** · `backend/tests/helpers/constraint-cases.ts` · 32 dòng
- **I** · `backend/tests/helpers/constraint-catalog.ts` · 70 dòng
- **I** · `backend/tests/helpers/core-test-handlers.ts` · 60 dòng
- **I** · `backend/tests/helpers/core-test-routes.ts` · 25 dòng
- **I** · `backend/tests/helpers/database-fixtures.ts` · 248 dòng
- **I** · `backend/tests/helpers/listing-contract.ts` · 26 dòng
- **I** · `backend/tests/helpers/listing-image-fixture.ts` · 15 dòng
- **I** · `backend/tests/helpers/log-capture.ts` · 21 dòng
- **I** · `backend/tests/helpers/migration-fixtures.ts` · 26 dòng
- **I** · `backend/tests/helpers/test-app.ts` · 23 dòng
- **C** · `backend/tests/helpers/test-database.ts` · 52 dòng
- **C** · `backend/tests/integration/account-deletion.test.ts` · 332 dòng
- **C** · `backend/tests/integration/account-management.test.ts` · 518 dòng
- **C** · `backend/tests/integration/auth-security.test.ts` · 300 dòng
- **I** · `backend/tests/integration/auth-user-migration.test.ts` · 151 dòng
- **I** · `backend/tests/integration/chat-migration.test.ts` · 42 dòng
- **I** · `backend/tests/integration/chat-module.test.ts` · 960 dòng
- **C** · `backend/tests/integration/chat-realtime.test.ts` · 220 dòng
- **I** · `backend/tests/integration/column-boundaries.test.ts` · 76 dòng
- **I** · `backend/tests/integration/conversation-constraints.test.ts` · 84 dòng
- **C** · `backend/tests/integration/database-safety.test.ts` · 53 dòng
- **I** · `backend/tests/integration/database.test.ts` · 36 dòng
- **I** · `backend/tests/integration/development-otp-inspector.test.ts` · 92 dòng
- **I** · `backend/tests/integration/foreign-key-constraints.test.ts` · 139 dòng
- **I** · `backend/tests/integration/listing-constraints.test.ts` · 159 dòng
- **I** · `backend/tests/integration/listing-crud.test.ts` · 915 dòng
- **C** · `backend/tests/integration/listing-discovery.test.ts` · 713 dòng
- **I** · `backend/tests/integration/listing-media-migration.test.ts` · 52 dòng
- **I** · `backend/tests/integration/listing-video.test.ts` · 651 dòng
- **I** · `backend/tests/integration/media-constraints.test.ts` · 125 dòng
- **C** · `backend/tests/integration/media-lifecycle.test.ts` · 558 dòng
- **I** · `backend/tests/integration/message-constraints.test.ts` · 82 dòng
- **I** · `backend/tests/integration/not-null-constraints.test.ts` · 32 dòng
- **C** · `backend/tests/integration/notification-module.test.ts` · 396 dòng
- **I** · `backend/tests/integration/partial-index-constraints.test.ts` · 198 dòng
- **I** · `backend/tests/integration/price-special-values.test.ts` · 242 dòng
- **I** · `backend/tests/integration/proposal-constraints.test.ts` · 142 dòng
- **I** · `backend/tests/integration/province-catalog.test.ts` · 40 dòng
- **C** · `backend/tests/integration/reminder-module.test.ts` · 176 dòng
- **I** · `backend/tests/integration/supporting-constraints.test.ts` · 100 dòng
- **I** · `backend/tests/integration/unique-constraints.test.ts` · 188 dòng
- **I** · `backend/tests/integration/unique-scopes.test.ts` · 97 dòng
- **I** · `backend/tests/integration/user-constraints.test.ts` · 131 dòng
- **I** · `backend/tests/integration/user-profile-constraints.test.ts` · 137 dòng
- **I** · `backend/tests/integration/verified-email-constraints.test.ts` · 143 dòng
- **I** · `backend/tests/tsconfig.json` · 9 dòng

</details>

<details>
<summary>Tài liệu repository (46 file)</summary>

- **C** · `docs/CODEBASE_AUDIT.md` · 304 dòng
- **I** · `docs/DOCUMENTATION_GUIDE.md` · 46 dòng
- **C** · `docs/ENGINEERING_GUIDELINES.md` · 201 dòng
- **I** · `docs/PROJECT_OVERVIEW.md` · 59 dòng
- **I** · `docs/README.md` · 14 dòng
- **I** · `docs/REFACTORING_BASELINE.md` · 309 dòng
- **I** · `docs/REFACTORING_PLAN.md` · 88 dòng
- **C** · `docs/REFACTORING_REPORT.md` · 99 dòng
- **C** · `docs/TECH_STACK.md` · 63 dòng
- **I** · `docs/api/CHAT_DESIGN.md` · 78 dòng
- **I** · `docs/api/CONVENTIONS.md` · 43 dòng
- **I** · `docs/api/LISTING_MEDIA_DESIGN.md` · 177 dòng
- **I** · `docs/api/NOTIFICATION_DESIGN.md` · 80 dòng
- **C** · `docs/api/REMINDER_DESIGN.md` · 46 dòng
- **I** · `docs/api/openapi.json` · 7688 dòng
- **I** · `docs/database/CHAT_SNAPSHOT_DESIGN.md` · 69 dòng
- **I** · `docs/database/INTEGRATION_TESTS.md` · 418 dòng
- **I** · `docs/database/README.md` · 67 dòng
- **I** · `docs/database/SCHEMA_REVIEW.md` · 49 dòng
- **I** · `docs/database/postgres_constraints.reference.sql` · 83 dòng
- **I** · `docs/database/schema.prisma` · 472 dòng
- **I** · `docs/requirements/FUNCTIONAL_REQUIREMENTS.md` · 216 dòng
- **I** · `docs/requirements/README.md` · 6 dòng
- **I** · `docs/requirements/modules/AUTH_REQUIREMENTS.md` · 50 dòng
- **I** · `docs/requirements/modules/CHAT_REQUIREMENTS.md` · 81 dòng
- **I** · `docs/requirements/modules/LISTING_REQUIREMENTS.md` · 115 dòng
- **I** · `docs/requirements/modules/MEDIA_REQUIREMENTS.md` · 59 dòng
- **I** · `docs/requirements/modules/NOTIFICATION_REQUIREMENTS.md` · 48 dòng
- **I** · `docs/requirements/modules/README.md` · 13 dòng
- **I** · `docs/requirements/modules/REMINDER_REQUIREMENTS.md` · 38 dòng
- **C** · `docs/requirements/modules/USER_REQUIREMENTS.md` · 75 dòng
- **I** · `docs/standards/CODE_FORMATTING.md` · 26 dòng
- **I** · `docs/structures/BACKEND_STRUCTURE.md` · 103 dòng
- **I** · `docs/structures/FRONTEND_STRUCTURE.md` · 157 dòng
- **I** · `docs/structures/README.md` · 9 dòng
- **I** · `docs/structures/ROOT_STRUCTURE.md` · 35 dòng
- **I** · `docs/testing/LOCAL_TEST_GUIDE.md` · 266 dòng
- **I** · `docs/workflows/ANALYSIS.md` · 35 dòng
- **I** · `docs/workflows/CI.md` · 56 dòng
- **I** · `docs/workflows/COMPLETION.md` · 19 dòng
- **I** · `docs/workflows/DESIGN.md` · 28 dòng
- **I** · `docs/workflows/DEVELOPMENT_WORKFLOW.md` · 44 dòng
- **I** · `docs/workflows/IMPLEMENTATION.md` · 34 dòng
- **I** · `docs/workflows/README.md` · 14 dòng
- **I** · `docs/workflows/REVIEW.md` · 19 dòng
- **I** · `docs/workflows/TESTING.md` · 31 dòng

</details>

<details>
<summary>Browser · harness (10 file)</summary>

- **C** · `frontend/e2e/auth-user.cjs` · 545 dòng
- **C** · `frontend/e2e/backend.cjs` · 59 dòng
- **C** · `frontend/e2e/cdp.cjs` · 97 dòng
- **C** · `frontend/e2e/chat-ui.cjs` · 273 dòng
- **C** · `frontend/e2e/chat.cjs` · 186 dòng
- **C** · `frontend/e2e/listing-follow.cjs` · 129 dòng
- **C** · `frontend/e2e/listing-management.cjs` · 121 dòng
- **C** · `frontend/e2e/listing.cjs` · 403 dòng
- **C** · `frontend/e2e/notification.cjs` · 305 dòng
- **C** · `frontend/e2e/reminder.cjs` · 162 dòng

</details>

<details>
<summary>Frontend · shell, core và shared (25 file)</summary>

- **I** · `frontend/src/app/app.config.ts` · 19 dòng
- **I** · `frontend/src/app/app.html` · 47 dòng
- **C** · `frontend/src/app/app.routes.ts` · 139 dòng
- **I** · `frontend/src/app/app.scss` · 149 dòng
- **C** · `frontend/src/app/app.spec.ts` · 87 dòng
- **C** · `frontend/src/app/app.ts` · 54 dòng
- **I** · `frontend/src/app/core/auth/auth.guards.spec.ts` · 50 dòng
- **I** · `frontend/src/app/core/auth/auth.guards.ts` · 21 dòng
- **C** · `frontend/src/app/core/auth/auth.interceptor.spec.ts` · 162 dòng
- **C** · `frontend/src/app/core/auth/auth.interceptor.ts` · 52 dòng
- **C** · `frontend/src/app/core/auth/session-destination.ts` · 11 dòng
- **I** · `frontend/src/app/core/auth/session.service.spec.ts` · 90 dòng
- **C** · `frontend/src/app/core/auth/session.service.ts` · 170 dòng
- **I** · `frontend/src/app/core/http/api-error.ts` · 43 dòng
- **C** · `frontend/src/app/core/http/api.config.ts` · 13 dòng
- **I** · `frontend/src/app/core/http/api.decode.ts` · 30 dòng
- **I** · `frontend/src/app/core/http/api.models.ts` · 74 dòng
- **I** · `frontend/src/app/shared/ui/action-state.ts` · 25 dòng
- **I** · `frontend/src/app/shared/ui/feedback.html` · 9 dòng
- **I** · `frontend/src/app/shared/ui/feedback.ts` · 10 dòng
- **I** · `frontend/src/app/shared/validation/account.validators.spec.ts` · 19 dòng
- **I** · `frontend/src/app/shared/validation/account.validators.ts` · 12 dòng
- **I** · `frontend/src/index.html` · 13 dòng
- **I** · `frontend/src/main.ts` · 8 dòng
- **I** · `frontend/src/styles.scss` · 462 dòng

</details>

<details>
<summary>Frontend · auth (14 file)</summary>

- **I** · `frontend/src/app/features/auth/components/otp-input.html` · 22 dòng
- **I** · `frontend/src/app/features/auth/components/otp-input.ts` · 61 dòng
- **I** · `frontend/src/app/features/auth/components/reauth-input.html` · 32 dòng
- **I** · `frontend/src/app/features/auth/components/reauth-input.spec.ts` · 34 dòng
- **I** · `frontend/src/app/features/auth/components/reauth-input.ts` · 32 dòng
- **I** · `frontend/src/app/features/auth/data-access/auth.api.ts` · 92 dòng
- **I** · `frontend/src/app/features/auth/pages/login.page.html` · 75 dòng
- **C** · `frontend/src/app/features/auth/pages/login.page.ts` · 64 dòng
- **I** · `frontend/src/app/features/auth/pages/register.page.html` · 56 dòng
- **I** · `frontend/src/app/features/auth/pages/register.page.spec.ts` · 46 dòng
- **I** · `frontend/src/app/features/auth/pages/register.page.ts` · 84 dòng
- **I** · `frontend/src/app/features/auth/pages/reset.page.html` · 32 dòng
- **I** · `frontend/src/app/features/auth/pages/reset.page.ts` · 45 dòng
- **I** · `frontend/src/app/features/auth/public-api.ts` · 3 dòng

</details>

<details>
<summary>Frontend · chat (35 file)</summary>

- **I** · `frontend/src/app/features/chat/components/chat-composer.html` · 59 dòng
- **I** · `frontend/src/app/features/chat/components/chat-composer.scss` · 103 dòng
- **I** · `frontend/src/app/features/chat/components/chat-composer.spec.ts` · 75 dòng
- **I** · `frontend/src/app/features/chat/components/chat-composer.ts` · 66 dòng
- **I** · `frontend/src/app/features/chat/components/chat-image.scss` · 19 dòng
- **I** · `frontend/src/app/features/chat/components/chat-image.ts` · 48 dòng
- **I** · `frontend/src/app/features/chat/components/message-history.html` · 62 dòng
- **I** · `frontend/src/app/features/chat/components/message-history.scss` · 132 dòng
- **I** · `frontend/src/app/features/chat/components/message-history.spec.ts` · 35 dòng
- **I** · `frontend/src/app/features/chat/components/message-history.ts` · 152 dòng
- **I** · `frontend/src/app/features/chat/components/start-chat.ts` · 53 dòng
- **I** · `frontend/src/app/features/chat/components/transaction-card.html` · 59 dòng
- **I** · `frontend/src/app/features/chat/components/transaction-card.scss` · 71 dòng
- **I** · `frontend/src/app/features/chat/components/transaction-card.ts` · 18 dòng
- **I** · `frontend/src/app/features/chat/data-access/chat.api.ts` · 119 dòng
- **I** · `frontend/src/app/features/chat/data-access/chat.decode.spec.ts` · 36 dòng
- **I** · `frontend/src/app/features/chat/data-access/chat.decode.ts` · 174 dòng
- **I** · `frontend/src/app/features/chat/models/chat.models.ts` · 78 dòng
- **I** · `frontend/src/app/features/chat/models/message-presentation.spec.ts` · 50 dòng
- **I** · `frontend/src/app/features/chat/models/message-presentation.ts` · 47 dòng
- **C** · `frontend/src/app/features/chat/pages/conversation.page.html` · 183 dòng
- **I** · `frontend/src/app/features/chat/pages/conversation.page.scss` · 245 dòng
- **C** · `frontend/src/app/features/chat/pages/conversation.page.ts` · 230 dòng
- **I** · `frontend/src/app/features/chat/pages/inbox.page.html` · 137 dòng
- **I** · `frontend/src/app/features/chat/pages/inbox.page.scss` · 237 dòng
- **I** · `frontend/src/app/features/chat/pages/inbox.page.ts` · 34 dòng
- **I** · `frontend/src/app/features/chat/pages/workspace.page.html` · 28 dòng
- **I** · `frontend/src/app/features/chat/pages/workspace.page.scss` · 101 dòng
- **C** · `frontend/src/app/features/chat/pages/workspace.page.ts` · 55 dòng
- **I** · `frontend/src/app/features/chat/public-api.ts` · 2 dòng
- **C** · `frontend/src/app/features/chat/state/chat-realtime.ts` · 114 dòng
- **C** · `frontend/src/app/features/chat/state/conversation.state.spec.ts` · 188 dòng
- **C** · `frontend/src/app/features/chat/state/conversation.state.ts` · 250 dòng
- **I** · `frontend/src/app/features/chat/state/inbox.state.spec.ts` · 123 dòng
- **C** · `frontend/src/app/features/chat/state/inbox.state.ts` · 151 dòng

</details>

<details>
<summary>Frontend · listing (59 file)</summary>

- **I** · `frontend/src/app/features/listing/components/infinite-scroll.spec.ts` · 49 dòng
- **I** · `frontend/src/app/features/listing/components/infinite-scroll.ts` · 36 dòng
- **I** · `frontend/src/app/features/listing/components/listing-card.html` · 20 dòng
- **I** · `frontend/src/app/features/listing/components/listing-card.scss` · 42 dòng
- **I** · `frontend/src/app/features/listing/components/listing-card.spec.ts` · 43 dòng
- **I** · `frontend/src/app/features/listing/components/listing-card.ts` · 18 dòng
- **I** · `frontend/src/app/features/listing/components/listing-follow.html` · 46 dòng
- **I** · `frontend/src/app/features/listing/components/listing-follow.spec.ts` · 37 dòng
- **I** · `frontend/src/app/features/listing/components/listing-follow.ts` · 22 dòng
- **I** · `frontend/src/app/features/listing/components/listing-gallery.html` · 19 dòng
- **I** · `frontend/src/app/features/listing/components/listing-gallery.scss` · 10 dòng
- **I** · `frontend/src/app/features/listing/components/listing-gallery.ts` · 20 dòng
- **I** · `frontend/src/app/features/listing/components/listing-media.html` · 29 dòng
- **I** · `frontend/src/app/features/listing/components/listing-media.scss` · 35 dòng
- **I** · `frontend/src/app/features/listing/components/listing-media.spec.ts` · 129 dòng
- **I** · `frontend/src/app/features/listing/components/listing-media.ts` · 96 dòng
- **I** · `frontend/src/app/features/listing/components/listing-price.ts` · 15 dòng
- **I** · `frontend/src/app/features/listing/data-access/listing-error.ts` · 33 dòng
- **I** · `frontend/src/app/features/listing/data-access/listing-follow.api.spec.ts` · 24 dòng
- **I** · `frontend/src/app/features/listing/data-access/listing-follow.api.ts` · 31 dòng
- **I** · `frontend/src/app/features/listing/data-access/listing-management.api.spec.ts` · 80 dòng
- **I** · `frontend/src/app/features/listing/data-access/listing-management.api.ts` · 66 dòng
- **I** · `frontend/src/app/features/listing/data-access/listing.api.spec.ts` · 86 dòng
- **I** · `frontend/src/app/features/listing/data-access/listing.api.ts` · 72 dòng
- **I** · `frontend/src/app/features/listing/data-access/listing.decode.ts` · 194 dòng
- **I** · `frontend/src/app/features/listing/guards/listing-editor.guard.ts` · 5 dòng
- **I** · `frontend/src/app/features/listing/models/discovery-query.spec.ts` · 44 dòng
- **I** · `frontend/src/app/features/listing/models/discovery-query.ts` · 87 dòng
- **I** · `frontend/src/app/features/listing/models/listing-form.spec.ts` · 34 dòng
- **I** · `frontend/src/app/features/listing/models/listing-form.ts` · 42 dòng
- **I** · `frontend/src/app/features/listing/models/listing-management.models.ts` · 17 dòng
- **I** · `frontend/src/app/features/listing/models/listing.models.ts` · 55 dòng
- **I** · `frontend/src/app/features/listing/pages/detail.page.html` · 63 dòng
- **I** · `frontend/src/app/features/listing/pages/detail.page.scss` · 29 dòng
- **I** · `frontend/src/app/features/listing/pages/detail.page.spec.ts` · 104 dòng
- **I** · `frontend/src/app/features/listing/pages/detail.page.ts` · 75 dòng
- **I** · `frontend/src/app/features/listing/pages/discovery.page.html` · 176 dòng
- **I** · `frontend/src/app/features/listing/pages/discovery.page.scss` · 75 dòng
- **I** · `frontend/src/app/features/listing/pages/discovery.page.spec.ts` · 88 dòng
- **I** · `frontend/src/app/features/listing/pages/discovery.page.ts` · 155 dòng
- **I** · `frontend/src/app/features/listing/pages/editor.page.html` · 212 dòng
- **I** · `frontend/src/app/features/listing/pages/editor.page.scss` · 52 dòng
- **I** · `frontend/src/app/features/listing/pages/editor.page.spec.ts` · 68 dòng
- **C** · `frontend/src/app/features/listing/pages/editor.page.ts` · 123 dòng
- **I** · `frontend/src/app/features/listing/pages/followed-listings.page.html` · 32 dòng
- **I** · `frontend/src/app/features/listing/pages/followed-listings.page.scss` · 12 dòng
- **I** · `frontend/src/app/features/listing/pages/followed-listings.page.spec.ts` · 62 dòng
- **I** · `frontend/src/app/features/listing/pages/followed-listings.page.ts` · 33 dòng
- **I** · `frontend/src/app/features/listing/pages/my-listings.page.html` · 71 dòng
- **I** · `frontend/src/app/features/listing/pages/my-listings.page.scss` · 35 dòng
- **I** · `frontend/src/app/features/listing/pages/my-listings.page.spec.ts` · 67 dòng
- **I** · `frontend/src/app/features/listing/pages/my-listings.page.ts` · 112 dòng
- **I** · `frontend/src/app/features/listing/state/discovery.store.spec.ts` · 68 dòng
- **C** · `frontend/src/app/features/listing/state/discovery.store.ts` · 83 dòng
- **I** · `frontend/src/app/features/listing/state/listing-editor.spec.ts` · 165 dòng
- **C** · `frontend/src/app/features/listing/state/listing-editor.ts` · 209 dòng
- **I** · `frontend/src/app/features/listing/state/listing-follow.state.spec.ts` · 128 dòng
- **C** · `frontend/src/app/features/listing/state/listing-follow.state.ts` · 176 dòng
- **I** · `frontend/src/app/features/listing/testing/listing.fixture.ts` · 47 dòng

</details>

<details>
<summary>Frontend · media (5 file)</summary>

- **I** · `frontend/src/app/features/media/data-access/media-upload.api.spec.ts` · 55 dòng
- **C** · `frontend/src/app/features/media/data-access/media-upload.api.ts` · 63 dòng
- **I** · `frontend/src/app/features/media/public-api.ts` · 2 dòng
- **I** · `frontend/src/app/features/media/state/media-draft.spec.ts` · 144 dòng
- **C** · `frontend/src/app/features/media/state/media-draft.ts` · 247 dòng

</details>

<details>
<summary>Frontend · notification (13 file)</summary>

- **I** · `frontend/src/app/features/notification/components/notification-center.html` · 12 dòng
- **I** · `frontend/src/app/features/notification/components/notification-center.scss` · 21 dòng
- **I** · `frontend/src/app/features/notification/components/notification-center.ts` · 14 dòng
- **I** · `frontend/src/app/features/notification/data-access/notification.api.ts` · 57 dòng
- **I** · `frontend/src/app/features/notification/data-access/notification.decode.spec.ts` · 34 dòng
- **I** · `frontend/src/app/features/notification/data-access/notification.decode.ts` · 62 dòng
- **I** · `frontend/src/app/features/notification/models/notification.models.ts` · 24 dòng
- **I** · `frontend/src/app/features/notification/pages/notifications.page.html` · 60 dòng
- **I** · `frontend/src/app/features/notification/pages/notifications.page.scss` · 46 dòng
- **I** · `frontend/src/app/features/notification/pages/notifications.page.ts` · 25 dòng
- **I** · `frontend/src/app/features/notification/public-api.ts` · 1 dòng
- **C** · `frontend/src/app/features/notification/state/notification.state.spec.ts` · 180 dòng
- **C** · `frontend/src/app/features/notification/state/notification.state.ts` · 191 dòng

</details>

<details>
<summary>Frontend · reminder (10 file)</summary>

- **I** · `frontend/src/app/features/reminder/components/reminder-card.html` · 46 dòng
- **I** · `frontend/src/app/features/reminder/components/reminder-card.scss` · 55 dòng
- **I** · `frontend/src/app/features/reminder/components/reminder-card.spec.ts` · 41 dòng
- **I** · `frontend/src/app/features/reminder/components/reminder-card.ts` · 15 dòng
- **I** · `frontend/src/app/features/reminder/data-access/reminder.api.spec.ts` · 36 dòng
- **I** · `frontend/src/app/features/reminder/data-access/reminder.api.ts` · 38 dòng
- **I** · `frontend/src/app/features/reminder/models/reminder.models.ts` · 25 dòng
- **I** · `frontend/src/app/features/reminder/public-api.ts` · 1 dòng
- **C** · `frontend/src/app/features/reminder/state/reminder.state.spec.ts` · 164 dòng
- **C** · `frontend/src/app/features/reminder/state/reminder.state.ts` · 97 dòng

</details>

<details>
<summary>Frontend · user (30 file)</summary>

- **I** · `frontend/src/app/features/user/components/avatar.html` · 7 dòng
- **I** · `frontend/src/app/features/user/components/avatar.spec.ts` · 38 dòng
- **I** · `frontend/src/app/features/user/components/avatar.ts` · 44 dòng
- **I** · `frontend/src/app/features/user/data-access/user.api.spec.ts` · 25 dòng
- **I** · `frontend/src/app/features/user/data-access/user.api.ts` · 131 dòng
- **C** · `frontend/src/app/features/user/pages/account.page.html` · 60 dòng
- **C** · `frontend/src/app/features/user/pages/account.page.ts` · 28 dòng
- **C** · `frontend/src/app/features/user/pages/contacts.page.html` · 43 dòng
- **C** · `frontend/src/app/features/user/pages/contacts.page.ts` · 83 dòng
- **I** · `frontend/src/app/features/user/pages/deletion.page.html` · 50 dòng
- **I** · `frontend/src/app/features/user/pages/deletion.page.spec.ts` · 59 dòng
- **I** · `frontend/src/app/features/user/pages/deletion.page.ts` · 63 dòng
- **C** · `frontend/src/app/features/user/pages/edit-profile.page.html` · 55 dòng
- **I** · `frontend/src/app/features/user/pages/edit-profile.page.ts` · 103 dòng
- **I** · `frontend/src/app/features/user/pages/password.page.html` · 20 dòng
- **I** · `frontend/src/app/features/user/pages/password.page.ts` · 45 dòng
- **I** · `frontend/src/app/features/user/pages/public-profile.page.html` · 67 dòng
- **I** · `frontend/src/app/features/user/pages/public-profile.page.spec.ts` · 53 dòng
- **I** · `frontend/src/app/features/user/pages/public-profile.page.ts` · 84 dòng
- **I** · `frontend/src/app/features/user/pages/relationships.page.html` · 50 dòng
- **I** · `frontend/src/app/features/user/pages/relationships.page.spec.ts` · 60 dòng
- **I** · `frontend/src/app/features/user/pages/relationships.page.ts` · 87 dòng
- **I** · `frontend/src/app/features/user/pages/sessions.page.html` · 47 dòng
- **I** · `frontend/src/app/features/user/pages/sessions.page.ts` · 45 dòng
- **C** · `frontend/src/app/features/user/pages/username.page.html` · 20 dòng
- **I** · `frontend/src/app/features/user/pages/username.page.spec.ts` · 41 dòng
- **C** · `frontend/src/app/features/user/pages/username.page.ts` · 46 dòng
- **I** · `frontend/src/app/features/user/public-api.ts` · 3 dòng
- **C** · `frontend/src/app/features/user/state/profile.store.spec.ts` · 56 dòng
- **C** · `frontend/src/app/features/user/state/profile.store.ts` · 33 dòng

</details>
