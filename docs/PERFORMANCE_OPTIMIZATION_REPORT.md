# Báo cáo tối ưu hiệu năng MVP Looply

## Tóm tắt

**COMPLETE** · Đã điều tra ba finding chính và chạy toàn bộ hồi quy trên mã cuối.

Nhánh `perf/mvp-optimization` bắt đầu từ `5e88c8ab8ffa5dcaec895408bb53ad7b4d09d959` trên `develop`, đã chứa thay đổi Reliability & Security từ PR #33. Working tree ban đầu sạch. Phạm vi gồm bảy module Backend, các store và luồng Angular, PostgreSQL/Prisma, Redis, Socket.IO, storage và worker.

Các thay đổi tập trung vào LR-11, LR-12 và LR-15. Backend giảm đọc lặp và định tuyến event trước khi xác thực các tab đích. Frontend giới hạn số lượt đồng bộ Notification cùng lúc. Inbox đọc số chưa đọc trong một truy vấn cho cả trang. Phát video so sánh tổng kích thước ngay trên nguồn byte sẽ dùng để trả về. [Code review trước đó](COMPREHENSIVE_CODE_REVIEW.md) · [Refactoring](REFACTORING_REPORT.md) · [Bug fixing](BUG_FIXING_REPORT.md) · [Reliability & Security](RELIABILITY_SECURITY_REPORT.md)

## Môi trường và phương pháp

- Windows 11 x64, Intel Core i5-12450HX với 12 luồng, RAM khoảng 15,8 GiB. Node 24.22.2, npm 11.19.1, Prisma 7.10.1 và Angular 21.2.26. PostgreSQL 17.11 trong Docker với kết nối thực trả `current_database() = looply_test` và bảy migration đã hoàn tất. Redis 7.4.12 dùng container test riêng, loopback và DB 15 đã xác minh bằng `CLIENT INFO`. Các fixture tạo ID và namespace riêng, dùng object store bộ nhớ/thư mục tạm cùng provider Auth giả.
- Đếm lệnh SQL tại `pg.Client.query` trong script tạm. So sánh bản trích từ commit gốc và mã hiện tại trên cùng máy, database test, cấu hình và hình dạng dữ liệu. Mỗi luồng có một lượt làm nóng và ba lượt đếm giống nhau. Riêng ca watermark cần một Notification đã xử lý để làm mốc. Event của fixture được ưu tiên khi claim để xác nhận đang đo đúng event. Script chỉ xuất nhãn và số lệnh, gồm lệnh transaction và lock. Query count ghi nhận số câu lệnh qua driver, không đại diện cho latency hay thời gian giữ khóa.
- Kiểm tra Socket.IO qua server và năm kết nối WebSocket thật. Đếm số lần gọi SessionService sau handshake. Kiểm tra Angular qua hai phương thức NotificationApi có quan hệ 1:1 với hai GET, một response được giữ lại có chủ đích để xác định chính xác thời điểm burst. Browser suite kiểm tra các luồng người dùng. [Fixture Backend](../backend/tests/helpers/auth-fixture.ts) · [Socket regression](../backend/tests/integration/chat-realtime.test.ts) · [Angular regression](../frontend/src/app/features/notification/state/notification.state.spec.ts)
- Kiểm tra storage qua provider local, sample video tổng hợp MP4/WebM và S3 adapter với phản hồi SDK có kiểm soát. FFmpeg/FFprobe `n8.1.3-1018-g945159fc5b-20261130` được xác minh bằng `-version` và dùng khi chạy test Backend. [HTTP video tests](../backend/tests/integration/listing-video.test.ts) · [S3 adapter tests](../backend/src/modules/media/object-store.spec.ts)

## Kết quả trước và sau

| Luồng và tải thử | Trước | Sau | Bằng chứng |
| --- | ---: | ---: | --- |
| LR-11 · Chat, 3 tab của participant và 2 tab không liên quan | 5 lần xác thực | 3 lần xác thực | Đếm qua Socket.IO thật. Kiểm tra lại phiên và membership trước phát |
| LR-11 · Notification cùng 5 tab, 2 tab thuộc recipient | 5 lần xác thực | 2 lần xác thực | Hai tab nhận đúng event. Sau thu hồi phiên, hai tab đích bị ngắt |
| LR-11 · Gửi tin văn bản không kết nối socket | 32 SQL | 27 SQL | Đếm qua driver. Lần đọc sơ bộ phục vụ khóa chỉ cần ID |
| LR-11 · Gửi có tab đang xem, pool một kết nối | Test hết hạn 5 giây khi probe đợi pool | Ca hồi quy hoàn tất và không tạo MESSAGE notification | Kiểm chứng topology tài nguyên giới hạn, mốc 5 giây là deadline test |
| LR-11 · Worker, một Listing edit tới 3 contact | 39 SQL | 36 SQL | Đếm qua driver và xác minh 3 Notification đã lưu cho event |
| LR-11 · Worker, tin mới gộp vào Notification chưa đọc | 26 SQL | 24 SQL | Đếm qua driver với nhóm đã có |
| LR-11 · Worker, event tin đã nằm ở watermark | 25 SQL | 20 SQL | Đếm qua driver, event mới có cùng Message reference và được hoàn tất qua outbox |
| LR-12 · Sửa cover của 5 ảnh và 1 video được giữ lại | 52 SQL, gồm 15 SELECT Media | 42 SQL, gồm 5 SELECT Media | Đếm qua driver. Vòng kiểm tra asset/reference sau khóa từ 12 xuống 2 SELECT |
| LR-12 · Mở 1 video đầy đủ hoặc một khoảng byte hợp lệ | 2 lượt storage, kiểm tra size rồi mở range | 1 lượt mở range có xác minh size | Đếm đường gọi adapter. HTTP test xác nhận 0 lượt `size()` riêng sau attach, SDK test xác nhận đọc range bằng một GET |
| LR-15 · 8 invalidation và 1 reconnect khi lượt đầu còn chờ | 10 list + 10 count | 2 list + 2 count | Đếm tại NotificationApi. Trước đây khởi phát cả 10 cặp khi lượt đầu còn chờ, nay khởi phát một cặp và xử lý cặp kế tiếp sau đó |
| Bổ sung · Inbox 4 hội thoại, mỗi hội thoại 24 tin | 16 SQL, gồm 4 count Message | 13 SQL, gồm 1 count Message | Đếm qua driver. Kiểm tra 16 tin chưa đọc mỗi hội thoại, loại 8 tin tự gửi |

## LR-11 — Chat, Socket.IO và Notification Outbox

Gateway dùng room theo User đã xác thực để tìm tab của recipient. Với Chat, gateway lấy ID participant hiện tại rồi kiểm tra phiên và membership của từng tab đích kể cả tab chưa mở hoặc join hội thoại. Room chỉ là điều kiện định tuyến. Payload event giữ nguyên và phát sau commit. Phiên bị thu hồi bị từ chối ở thao tác kế tiếp hoặc lúc socket đó là đích phát. Việc phát cho tài khoản khác không còn quét và ngắt các tab không liên quan. [Gateway](../backend/src/modules/chat/realtime/chat.gateway.ts) · [Chat access](../backend/src/modules/chat/chat-access.ts)

Lần đọc Conversation sơ bộ chỉ chọn Listing ID và User ID để lấy đúng tập khóa. Đọc lại dưới khóa vẫn quyết định quyền. Join, view và phát invalidation dùng lại cổng kiểm tra participant, bỏ xây DTO và đếm unread khi kết quả chỉ cần quyền truy cập. Probe presence kiểm tra JWT, trạng thái phiên và tab như trước trên chính transaction gửi tin. Redis không tham gia thao tác này. [Lookup Chat](../backend/src/modules/chat/chat.repository.ts) · [Gửi tin](../backend/src/modules/chat/message.service.ts) · [Presence](../backend/src/modules/notification/conversation-presence.ts)

Worker giữ cả hai lượt đọc nguồn trước và sau khóa. Tra cặp actor/recipient trong Set tạo từ tập đã khóa. Eligibility dùng một câu lệnh để kiểm tra cả hai User ACTIVE, Block hai chiều và recipient còn membership. Sự kiện trùng hoặc lùi watermark kết thúc trước khi đọc DB clock và boundary cập nhật. Đường ghi giữ receipt, fencing theo attempts, retry, idempotency và boundary tăng đơn điệu cho mark-all-read. Persistence vẫn ghi tuần tự theo từng recipient để bảo toàn ranh giới đồng thời. [Outbox worker](../backend/src/modules/notification/notification.worker.ts) · [Outbox repository](../backend/src/modules/notification/notification-outbox.repository.ts) · [Regression worker](../backend/tests/integration/notification-module.test.ts)

## LR-12 — Query, transaction và storage

Manifest lấy một lô metadata cuối và một lô ID có reference sau khi giữ khóa. Map theo ID phục vụ lookup, vòng lặp vẫn kiểm tra ảnh rồi video theo thứ tự client. Metadata lỗi đầu tiên, quyền sở hữu, reference trên asset bỏ khỏi gallery, cover, version, TEMP expiry và rollback giữ nguyên. Nhánh đính kèm asset mới vẫn kiểm tra readiness và expiry sau storage trước conditional update. Con số 52 → 42 áp dụng cụ thể cho manifest giữ nguyên membership, không quy đổi sang mọi ca create hoặc edit. [Manifest](../backend/src/modules/media/listing-manifest.service.ts) · [Lifecycle](../backend/src/modules/media/listing-media.service.ts) · [Regression Listing](../backend/tests/integration/listing-crud.test.ts)

Video local kiểm tra kích thước thực và loại file trên cùng descriptor sẽ phục vụ stream. S3 kiểm tra cả `Content-Length` và toàn bộ `Content-Range` ngay trong GET, hủy stream khi sai lệch. Ca HTTP thay đổi độ dài object sau attach và xác nhận 503 kể cả khi khoảng byte yêu cầu vẫn nằm trong file. Phân quyền, giới hạn byte, kiểm tra phiên trước trả stream, lỗi range và dọn descriptor khi ngắt vẫn theo luồng hiện có. HEAD upstream vẫn dùng để kiểm tra readiness ở upload và attach. [Object store](../backend/src/modules/media/object-store.ts) · [Delivery Listing](../backend/src/modules/listing/listing.service.ts)

Private image và snapshot còn đọc storage trong transaction. Các kiểm tra sau storage bảo vệ phiên/expiry, còn khóa phối hợp với thu hồi ảnh và account deletion. Chuyển I/O ra ngoài cần thiết kế và kiểm chứng race đọc/xóa hoặc expire. Proposal create vốn đã copy ảnh ngoài transaction rồi revalidate snapshot, Listing version/cycle và quyền trước publish. Đợt này giữ các cơ chế đó. [Private image](../backend/src/modules/chat/message.service.ts) · [Proposal](../backend/src/modules/chat/proposal.service.ts)

## LR-15 — Điều phối tải Notification

Store cho phép một cặp list/count đang chạy theo identity, kèm một cờ để tải lượt kế tiếp nếu có invalidation trong lúc chờ. Không thêm debounce hoặc timer. Reconnect và focus dùng cùng luồng. Sau lỗi một GET, chờ GET kia kết thúc rồi mới mở lượt kế tiếp. Toast được xử lý ngay và độc lập với số lần GET. Việc đổi tài khoản hoặc logout tách lượt tải cũ, không chặn việc nạp tài khoản mới.

Revision vẫn loại trang phân trang hoặc kết quả trước mutation. Đồng bộ sau mutation chờ lượt đọc lại mới nhất và giữ `asOf` phục vụ mark-all-read. Test dùng promise điều khiển được để kiểm tra burst, reconnect, unread count, đổi tài khoản, logout, lỗi từng phần, dữ liệu đến muộn và ranh giới read-all. HTTP contract và Chat recovery LR-01/LR-02 giữ nguyên. [Notification state](../frontend/src/app/features/notification/state/notification.state.ts) · [Notification contract](api/NOTIFICATION_DESIGN.md)

## Hạng mục bổ sung — Unread theo trang Inbox

Thay N phép đếm riêng bằng một truy vấn nhận tập hội thoại đã xác thực và giới hạn trang. PostgreSQL dùng key `(createdAt, id)` của từng read cursor và bỏ tin do caller gửi. Test kiểm tra tin trùng timestamp, cả trường hợp có và không có cursor, hội thoại trống và phân trang. Không thêm counter, cache hay index. [Chat repository](../backend/src/modules/chat/chat.repository.ts) · [Chat integration](../backend/tests/integration/chat-module.test.ts)

## Đánh giá theo module và hạ tầng

| Khu vực | Kết quả điều tra |
| --- | --- |
| Auth | Giữ refresh single-flight/multi-tab ở Angular, Argon2 ngoài khóa ở Backend, rotation, đọc lại phiên khi ghi và Redis Lua cho bước nguyên tử. Tái sử dụng connection đang giữ khóa chỉ ở presence |
| User | Follow/Block khóa hai tài khoản và đọc lại quyền trước ghi; danh sách quan hệ có giới hạn. Profile store và Blob URL đã quản lý theo identity/vòng đời. Account deletion giữ các pha độc lập cho transaction, physical cleanup và xác nhận cuối |
| Listing | Discovery chọn keyset có giới hạn trước hydrate và áp dụng lại visibility. Ca EXPLAIN hiện có chạy trên 2.000 bài test, kiểm tra search/nearby/random đều có `Limit` gốc và trả tối đa 13 candidates. Giữ revalidation, version, confirmation và quyền xem bài ẩn |
| Media | Ảnh/video được kiểm tra trước upload, giữ marker readiness, FFmpeg/FFprobe và guard cleanup. Giảm lookup dưới khóa ở manifest và kiểm tra storage trùng ở video delivery |
| Chat | Giảm projection sơ bộ, query unread và số tab cần xác thực. Giữ send idempotency, thứ tự, cursor, drafts và toàn bộ resync. Angular vẫn merge theo ID và sort theo key thời gian/ID; chưa thấy bằng chứng CPU để đổi |
| Notification | Giảm request Angular và thao tác worker. Giữ DB là nguồn unread và read boundary, outbox bền vững và toast theo event |
| Reminder | Evaluation cần profile hiện tại. Presentation cần một Redis `SET NX EX` khi profile thiếu dữ liệu; dùng chung TTL/session. Không đưa dữ liệu profile hoặc bảo đảm chỉ hiển thị một lần vào cache mới |
| Shared và Angular | Validation tại ranh giới, parser có giới hạn và thứ tự lỗi dùng chung. Route chính đã lazy-load, Discovery có điều phối query và phân trang, tài nguyên preview được giải phóng. Không thấy đường render hoặc khởi động được chứng minh cần thay đổi thêm |
| PostgreSQL/Prisma | Dùng constraint và index đã có. Batch lookup chỉ trên ID đã khóa, unread count chỉ trên trang hiện tại, SQL bind tham số. Vẫn còn truy vấn cục bộ phải đọc lại dưới lock |
| Redis, Socket.IO và worker | Redis phục hồi kết nối, fail-closed và no replay được giữ. Room dùng adapter hiện có. Worker giữ batch, cadence, retry, fencing, diagnostics và sweep TEMP LR-09 |

## Tối ưu chưa triển khai

- Bỏ kiểm tra lại dưới khóa, gom claim và ghi toàn bộ Notifications thành một lệnh, hoặc cache quyền theo socket đều ảnh hưởng tính đúng đắn. Số lượng statement đã giảm trong các ranh giới hiện tại.
- Chat UI có thể khởi phát lượt REST mới khi sự kiện đến qua nhiều đợt cập nhật của Angular. Việc giới hạn này cần phép đo riêng theo hội thoại, kèm scroll, drafts và reconnect. Giữ bộ lọc sự kiện theo hội thoại hiện tại từ LR-02.
- Chuyển private Media read ra ngoài transaction, chạy song song cleanup và tăng batch/poll là ứng viên cần số liệu lock wait, I/O và contention trước khi đổi. Phép thử pool một connection là ca kiểm chứng tái sử dụng connection, không phải tải đại diện cho production.
- Chưa thấy đủ bằng chứng để thêm index. Nếu dữ liệu lớn cho thấy aggregate `updatedAt` hoặc truy vấn claim tốn I/O, cần thu plan và số rows/buffers trên bộ dữ liệu đại diện rồi xin duyệt thay đổi schema/index. Đợt này không có quyết định cần chủ dự án phê duyệt.
- Chưa đo p50/p95, bộ nhớ trình duyệt, thời gian chờ khóa trong tải đồng thời hoặc tốc độ S3/R2 thật. Số SQL, request và storage operations chỉ chứng minh giảm công việc trong luồng đã đo. LR-07, LR-08, LR-13, LR-14, LR-16 và advisory LR-17 giữ phạm vi ở các nhiệm vụ riêng.

## Rà soát kỹ thuật

| Quy tắc | Kiểm tra trên diff |
| --- | --- |
| RULE-01 | Dùng batch theo trang/tập khóa, room Socket.IO và cờ pending trong store |
| RULE-02 | ID, revision và transaction được truyền tường minh, có comment tiếng Việt cho các biên đồng thời |
| RULE-03 | Query thuộc repository, nghiệp vụ thuộc module, Socket.IO ở gateway và request coordination ở NotificationState |
| RULE-04 | Giữ atomic save, cursor, Listing version, thứ tự lỗi và các kiểm tra dưới khóa |
| RULE-05 | Giữ xác thực token/phiên, Block, membership, thời hạn Media, fencing và dữ liệu private |
| RULE-06 | Chạy test app, thật PostgreSQL/Redis, HTTP, Socket.IO, Chrome và ca hồi quy của từng thay đổi |
| RULE-07 | Giữ thay đổi có số liệu. Phần đo dùng script tạm và công cụ có sẵn, không tạo framework đo mới |

Không thay API/DTO công khai, schema/migrations, index, dependencies, CI, UI design hoặc quy tắc session, rate limit, retry và retention. [Engineering Guidelines](ENGINEERING_GUIDELINES.md)

## Kết quả hồi quy

Các lệnh dưới đây chạy trên mã cuối. Backend unit/integration nhận cấu hình video qua `--env-file=../.video-tools/ci-pr32-monthly/video.env` và `.env` theo tiến trình, không sửa file cấu hình trong workspace. Integration trỏ Redis riêng bằng `TEST_REDIS_URL`. Prisma validate nhận `DATABASE_URL` từ URL test đã xác minh.

| Lệnh hoặc phạm vi | Kết quả |
| --- | --- |
| Backend `node --env-file=.env --env-file=../.video-tools/ci-pr32-monthly/video.env node_modules/vitest/vitest.mjs run` | **PASS** 168/168 trên 25 file |
| Backend `npm run test:api` | **PASS** 23/23 |
| Backend lệnh Vitest trên với `--config vitest.integration.config.ts` | **PASS** 597/597 trên 35 file, gồm các hồi quy PostgreSQL/Redis, WebSocket, storage local và FFmpeg thật |
| Backend `npm run typecheck`, `npm exec -- tsc --project tests/tsconfig.json`, `npm run build` | **PASS** |
| Backend `prisma validate --config prisma7.config.ts` | **PASS** |
| Frontend `npm test -- --watch=false` | **PASS** 156/156 trên 45 file |
| Frontend `npm exec -- ngc --project tsconfig.app.json --noEmit`, `npm exec -- tsc --project tsconfig.spec.json --noEmit`, `npm run build -- --configuration production` | **PASS** |
| Prettier trên TypeScript trong diff, liên kết tương đối báo cáo, `git diff --check` | **PASS** |
| Phép đếm SQL trước/sau, socket, REST và storage | **PASS** theo tải và giới hạn trong bảng số liệu |

Cảnh báo config loader Vitest và cảnh báo query đồng thời của pg vẫn xuất hiện. Lượt test gốc cố ý làm lỗi assertion đếm request và socket để quan sát baseline. Ca pool một connection trên đường cũ hết deadline 5 giây. Các lượt này là phép nhận diện, không tính vào số ca hồi quy đạt của mã cuối.

### Chrome

Chrome 159.0.8154.59, Backend/UI tại 3001/4201 cho Listing harness và 3002/4202 cho Auth/User. Chạy tuần tự với PostgreSQL `looply_test`, Redis test riêng, fake providers và video tool đúng pin. Từ repository root, dùng `node --env-file=.video-tools/ci-pr32-monthly/video.env --require ./backend/node_modules/tsx/dist/cjs/index.cjs` để chạy `frontend/e2e/listing.cjs` với các cờ dưới đây. Auth/User dùng `node` với `frontend/e2e/auth-user.cjs` và cùng video environment. Wrapper tạm truyền Redis test, đường dẫn FFmpeg/FFprobe và pin phiên bản vào phần cấu hình test mà hai harness nạp.

| Kịch bản | Cờ | Kết quả |
| --- | --- | --- |
| Discovery và Detail | Mặc định | **PASS** 9/9, gồm phát MP4 native |
| Listing Management | `--management` | **PASS** 7/7, gồm upload và gắn ảnh/video khi tạo bài |
| Listing Follow | `--follow` | **PASS** 7/7 |
| Chat và Inbox | `--chat --chat-ui` | **PASS** 11/11, gồm reconnect và HTTP 429 |
| Notification | `--chat --notifications` | **PASS** 6/6 |
| Reminder | `--chat --reminders` | **PASS** 6/6 |
| Auth/User | Harness riêng | **PASS** 28/28 |
| Tổng | 7 nhóm | **PASS** 74/74 |

Lượt đầu Discovery **FAIL** ở upload fixture với HTTP 503, còn Management **FAIL** khi chờ upload ảnh/video. Wrapper tạm lúc đó truyền đường dẫn binary mới nhưng đọc pin cũ từ `.env`. Hai nhóm đạt khi truyền đủ ba giá trị video đồng bộ và chạy lại nguyên harness. Các lượt lỗi không tính vào tổng. Trình duyệt khác, S3/R2 thật và CI **NOT RUN**.

Redis container dành cho test đã được dọn. Snapshot mã nguồn và script tạm còn trong `%TEMP%\looply-perf-7e9af77a66c0408ca6aa3d3420087c6c` vì chính sách thực thi chặn lệnh xóa tại đó. Thư mục nằm ngoài workspace và không chứa bản sao `.env`.

## Đánh giá cuối

Nhánh sẵn sàng để chủ dự án review. Toàn bộ thay đổi nằm trong working tree của `perf/mvp-optimization`, HEAD vẫn tại commit khởi điểm. Số liệu chứng minh giảm lượt SQL, xác thực, REST và I/O storage trong các luồng đã kiểm tra. Thời gian đáp ứng và sức tải production nằm ngoài phép đo local này.
