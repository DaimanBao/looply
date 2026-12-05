# Looply — Độ tin cậy và bảo mật MVP

## Tóm tắt

**PARTIAL**. LR-04 và LR-06 đã sửa và có kiểm thử hồi quy thực tế. LR-17 đã giảm các rủi ro có bản vá tương thích. Các advisory còn lại cần bản cập nhật upstream hoặc quyết định của chủ dự án.

- Nhánh `fix/reliability-security` bắt đầu từ `develop` tại `4ce4af7cdc90fb3ae190fe8ee3f916b3bc36db31`. Đã kiểm tra cây làm việc ban đầu sạch và commit MVP `b208828` là tổ tiên.
- Căn cứ phạm vi và đối chiếu hành vi với [review](COMPREHENSIVE_CODE_REVIEW.md), [refactoring](REFACTORING_REPORT.md), [hồi quy MVP](BUG_FIXING_REPORT.md) và [Engineering Guidelines](ENGINEERING_GUIDELINES.md).

## LR-04 — Redis tự phục hồi

`reconnectStrategy: false` đóng client vĩnh viễn sau lỗi kết nối. Đã tái lập cấu hình cũ bằng cùng node-redis, cắt đúng connection ID do fixture mở trên Redis riêng. Redis vẫn trả PONG nhưng client cũ ở trạng thái đóng. Startup hiện vẫn thử kết nối một lần, kiểm tra `CLIENT INFO` trước khi backend nhận HTTP. Sau startup, node-redis tự kết nối lại với backoff lũy thừa từ 50 ms, tối đa 2 giây cộng jitter dưới 200 ms. Client thực hiện lại handshake và chọn đúng DB theo URL trước `ready`. Startup giữ connect timeout 5 giây và command timeout được giữ theo mặc định của client.

[RedisStore](../backend/src/modules/auth/redis/redis-store.ts) giữ một client với native reconnect và `disableOfflineQueue`. Lệnh chưa chắc kết quả bị từ chối nếu socket đứt. Kết quả có thể đã được ghi ở Redis trước khi mất phản hồi, nên backend không tự phát lại lệnh. [Bootstrap](../backend/src/bootstrap.ts) ngăn reconnect khi bắt đầu shutdown và giữ socket đang tốt để HTTP drain trước khi đóng. Log chỉ ghi lần mất kết nối và phục hồi, không ghi URL hay exception thô. [Hướng dẫn Backend](../backend/README.md)

### Kiểm chứng Redis

- Hai lần cắt và phục hồi TCP bằng proxy chỉ dành cho fixture. Trong outage, các request song song tới Auth refresh, OTP request và Reminder presentation trả 503. `GET /api/users/me` chỉ cần PostgreSQL nên phiên hợp lệ tiếp tục dùng được và token sai hoặc phiên đã thu hồi vẫn trả 401.
- Quota đã tiêu thụ trước outage vẫn trả 429 sau mỗi lần reconnect. OTP đã cấp trước outage không được xác nhận khi outage, dùng được đúng một lần sau khi hồi phục. Reminder presentation khôi phục và tiếp tục giới hạn một lần mỗi phiên.
- Cắt socket sau khi Redis thực hiện lệnh ghi nhưng trước khi gửi kết quả. Caller nhận 503, request tiếp theo trong outage cũng nhận 503. Counter quan sát độc lập vẫn là 1 sau hồi phục. Từ chối khởi động khi Redis không truy cập được và không có kết nối mới sau khi shutdown bắt đầu trong lúc reconnect.
- Kiểm tra log chuyển trạng thái đúng hai cặp mất kết nối/phục hồi, không in URL. Test dùng Redis 7.4 riêng trên loopback, DB 15 đã xác minh bằng `CLIENT INFO`. Proxy chỉ đóng socket do test mở. [Kiểm thử Redis thật](../backend/tests/integration/redis-recovery.test.ts)

Khả năng giữ OTP, proof và quota phụ thuộc Redis giữ dữ liệu và TTL khi dịch vụ hồi phục. Test này mô phỏng đứt đường kết nối và giữ dataset thật. Phục hồi dữ liệu sau mất Redis hoặc failover đa nút nằm ngoài phạm vi.

## LR-06 — Chẩn đoán lỗi worker

Notification và Account/Media đã có retry bền vững nhưng `runOnce` nuốt phần ngữ cảnh. Notification trước đây cũng dùng cùng nhánh catch cho transaction và phát realtime. [NotificationWorker](../backend/src/modules/notification/notification.worker.ts) tách hai giai đoạn. Listener lỗi đồng bộ hoặc bất đồng bộ đều được cô lập, các listener khác vẫn nhận lần phát. Khi phát lỗi sau commit, log có mã `NOTIFICATION_DELIVERY_FAILED` và số lượt phát lỗi. Worker giữ Notification và receipt đã lưu để REST tiếp tục phục vụ.

[AccountCleanup](../backend/src/modules/user/deletion/deletion.worker.ts) ghi thao tác xử lý account, Media hoặc hoàn tất. Hai repository trả timestamp retry chỉ khi ghi thành công dưới fence `id + attempts + PROCESSING`. Log gồm worker, loại và ID job, số lần nhận, thao tác, mã lỗi cố định, quyết định và thời điểm retry đã lưu. Lượt cũ bị fence không bị đếm thành retry mới. [Log cảnh báo job](../backend/src/jobs/job-diagnostics.ts) chỉ nhận metadata đã chọn và cô lập lỗi ghi log khỏi kết quả đã lưu. [CleanupLoop](../backend/src/jobs/cleanup-loop.ts) ghi tên worker và bước poll khi lỗi thoát ra ngoài xử lý job.

### Kiểm chứng worker

- PostgreSQL thật kiểm tra rollback Notification và receipt, timestamp retry trong log khớp hàng được lưu, xử lý lại thành công không tạo trùng. Lỗi listener sau commit giữ `PROCESSED`, receipt và dữ liệu REST. Lượt lease cũ không sửa claim mới hoặc ghi cảnh báo retry.
- Fixture Account và Media thất bại tại object storage, kiểm tra lịch retry bền vững, log không chứa giá trị riêng tư hoặc storage key, và retry hoàn tất theo fence hiện có. [Notification](../backend/tests/integration/notification-module.test.ts) · [Account](../backend/tests/integration/account-deletion.test.ts) · [Media](../backend/tests/integration/media-lifecycle.test.ts)

Lỗi claim, sweep hoặc lưu retry khi PostgreSQL từ chối ghi vẫn đi qua log cấp poll. Khi đó không có timestamp đã lưu để báo. Các khoảng poll, lease, backoff, transaction, SKIP LOCKED và khóa idempotency giữ nguyên.

## LR-17 — Kết quả audit dependency

Ngày 05/12/2026, đã chạy `npm audit --json` và `npm audit --omit=dev --json` tại cả hai package trước và sau sửa. Số mục bên dưới là số package npm báo, có thể gồm package tổ tiên bị ảnh hưởng từ cùng advisory. Dịch vụ audit phản hồi đầy đủ. npm vẫn trả mã nonzero vì còn advisory.

| Graph | Trước | Sau | Advisory trực tiếp trước → sau |
| --- | --- | --- | --- |
| Backend đầy đủ | 9 gồm 1 critical và 8 high | 6 high | 6 → 2 |
| Backend `--omit=dev` | 7 gồm 1 critical và 6 high | 3 high | 6 → 1 |
| Frontend đầy đủ | 15 gồm 1 critical, 4 high, 10 moderate | 14 gồm 4 high và 10 moderate | 29 → 25 |
| Frontend `--omit=dev` | 3 high | 3 high | 1 → 1 |

### Bản vá đã dùng

| Advisory | Package và đường đi | Kết quả và tương thích |
| --- | --- | --- |
| GHSA-c8pq-854x-25q2, high | Backend `socket.io → engine.io` 6.6.12. Bề mặt handshake của realtime thực sự chạy ở server, có nguy cơ cạn bộ nhớ theo advisory. | npm resolve `6.6.13`, bản vá nhỏ nhất trong khoảng `~6.6.0`. Đường production đã hết advisory này. [Advisory](https://github.com/advisories/GHSA-c8pq-854x-25q2) |
| GHSA-37g9-w4hg-h9qr, high | `socket.io → engine.io / socket.io-adapter → ws` 8.21.3. Node backend dùng transport WebSocket thực tế. | `engine.io` 6.6.13 và `socket.io-adapter` 2.5.9 chuyển range sang `^8.23.0`, lock resolve `ws` 8.23.1. Bản vá bắt đầu từ 8.23.0. Backend production đã hết advisory `ws`, Node test client và graph frontend vẫn còn như phân tích bên dưới. [Advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) |
| GHSA-ghv9-86vm-4v8m critical, GHSA-m6qr-m48x-3xhh và GHSA-w3gc-668g-rf8f high | `cross-spawn` 7.0.6. Backend qua `argon2 → cross-env` và công cụ Prisma. Frontend qua `@angular/cli → @modelcontextprotocol/sdk`. Advisory liên quan khởi chạy command trên Windows. Đường cài đặt hoặc tooling tồn tại, chưa thấy request ứng dụng truyền input vào API này. | `7.1.2` nằm trong range cha và chứa bản vá cả ba. Mức tối thiểu tương ứng là 7.1.0, 7.1.0 và 7.1.1. [GHSA-ghv9](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [GHSA-m6qr](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) · [GHSA-w3gc](https://github.com/advisories/GHSA-w3gc-668g-rf8f) |
| GHSA-ph3c-p786-j4rp, high | `@angular/cli → pacote / node-gyp → tar` 7.5.23. Xử lý archive package ở tooling, có rủi ro khi đọc archive không tin cậy. | `tar` 7.5.24 vá xử lý kích thước archive cho advisory này trong range hiện tại. [Advisory](https://github.com/advisories/GHSA-ph3c-p786-j4rp) |

Đã sửa [lockfile Backend](../backend/package-lock.json) và [lockfile Frontend](../frontend/package-lock.json) bằng npm. Giữ nguyên manifest trực tiếp, Socket.IO 4.8.1, Angular 21, Prisma 7.10.1, Redis 6.3.1 và Node 24. So sánh diff xác nhận các thay đổi resolve ở đúng nhóm nêu trên. `npm ci --no-audit` cài sạch thành công ở cả hai package.

### Advisory còn lại và quyết định cần duyệt

| Advisory và phiên bản đang khóa | Bề mặt đã xác minh | Lựa chọn |
| --- | --- | --- |
| GHSA-7589-6fvf-x4pw, high. Backend `@prisma/client → prisma → @prisma/config → effect@3.20.0` | Audit production vẫn thấy nhánh peer Prisma. Advisory áp dụng cho `Schema.TemplateLiteral` với dữ liệu phù hợp. Looply dùng generated Prisma Client và Zod cho request, chưa thấy endpoint gọi Schema.TemplateLiteral. Prisma CLI và cấu hình vẫn là bề mặt cần kiểm soát. | Bản vá Effect từ 3.22.1. `@prisma/config@7.10.1` pin đúng 3.20.0. Cần bản Prisma đồng bộ đã sửa hoặc phê duyệt riêng để thử override/đổi pin và kiểm chứng Prisma toàn tuyến. npm gợi ý Prisma 6.12.0, lệch công nghệ đã chốt. [Advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw) |
| GHSA-37g9-w4hg-h9qr, high. Cả hai graph `socket.io-client@4.8.1 → engine.io-client@6.6.8 → ws@8.21.3` | Backend dùng Node client ở integration test. Frontend có đường dependency này trong production graph, nhưng browser export dùng WebSocket gốc và build browser-only không có các dấu hiệu triển khai Node `ws` đã tìm. Không suy rộng sang SSR hoặc Node client ngoài đường chạy hiện tại. | `engine.io-client` mới nhất kiểm tra vẫn yêu cầu `~8.21.0`, không nhận bản vá 8.23.0. Chờ upstream đổi range hoặc duyệt thử override theo parent trên hai package. |
| GHSA-qxr8-q827-836c và GHSA-c6wh-w8c3-cv3g, moderate. `@angular/cli → pacote → cacache / @npmcli/package-json → glob@13.0.7` | Tooling đọc glob ignore/path trong môi trường build, ảnh hưởng giới hạn mở rộng và tính đúng của ignore. Chưa thấy input HTTP đưa vào Node tooling này. | Bản vá từ 14.0.6. Các range cha giữ glob 13. Cần cập nhật chuỗi parent hoặc duyệt thay đổi major có kiểm chứng. [GHSA-qxr8](https://github.com/advisories/GHSA-qxr8-q827-836c) · [GHSA-c6wh](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) |
| GHSA-g3hv-75wg-m249 và GHSA-c859-jr93-m5j4, moderate. `@angular/cli → pacote → glob / npm-packlist → ignore-walk / sigstore → @sigstore/tuf → tuf-js → @tufjs/models → minimatch@10.2.6` | Pattern handling và escaping có rủi ro CPU hoặc chọn sai path trong tooling. Chưa thấy đường thực thi liên quan tới API. | Bản vá lần lượt từ 11.0.1 và 11.0.8. Chờ chain parent dùng range tương thích. Angular CLI 21.2.32 vẫn dùng pacote 21.5.1. [GHSA-g3hv](https://github.com/advisories/GHSA-g3hv-75wg-m249) · [GHSA-c859](https://github.com/advisories/GHSA-c859-jr93-m5j4) |
| 20 advisory `tar@7.5.24` còn lại, 19 high và 1 moderate | Gồm thoát vùng giải nén qua symlink, xử lý metadata tar/PAX và cạn tài nguyên khi đọc archive. Đường `@angular/cli → pacote / @npmcli/run-script → node-gyp → tar` thuộc build/install, có thể xử lý artifact do registry hoặc nguồn package cấp. Upload Media của Looply chạy pipeline khác. | Các bản vá tổng hợp cần ít nhất tar 8.0.2, nằm ngoài range hiện có. Cần parent cập nhật trước hoặc duyệt thử nâng tooling tương thích Angular. |

Advisory tar còn mở, theo mã GHSA của npm audit. Moderate `p96f-8xj2-g85p`. High `25mm-r35j-6hgm`, `mhqm-9wj8-w7r4`, `jmj2-9c5q-vw73`, `hqgx-p3r3-2cfg`, `gvrf-jx37-rjv5`, `6wwr-g865-f46r`, `4pf9-5fpx-xmr6`, `3wwj-8j6r-q339`, `98v3-7xjr-fg83`, `wpwg-r92p-fjjh`, `rgjp-p5j7-w36x`, `qv2w-fc3h-pm27`, `mpg7-vg3p-wc3m`, `ffhw-4r4q-5cwv`, `7c32-79xj-j3jp`, `72fp-85cc-g945`, `xm6h-2993-3ch9`, `9hmx-4f52-v64x`, `9239-v992-p74f`. [GitHub Advisory Database](https://github.com/advisories?query=ecosystem%3Anpm+affects%3Atar)

## Hồi quy

PostgreSQL 17.11 đã xác minh `current_database() = looply_test`, schema `public` và bảy migration đã áp dụng. Integration chạy tuần tự với Redis test DB 15 và storage fixture riêng. Kiểm tra FFmpeg/FFprobe thật từ bản pin Backend cho test đơn vị và integration. Node 24.22.2, npm 11.19.1.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend `node --env-file=.env --env-file=../.video-tools/ci-pr32-monthly/video.env node_modules/vitest/vitest.mjs run` | PASS 168/168 |
| Backend `npm run test:api` | PASS 23/23 |
| Backend integration đích `vitest run --config vitest.integration.config.ts redis-recovery notification-module account-deletion media-lifecycle` | PASS 38/38, gồm 2 test outage và 1 test delivery sau commit mới |
| Backend `node --env-file=.env --env-file=../.video-tools/ci-pr32-monthly/video.env node_modules/vitest/vitest.mjs run --config vitest.integration.config.ts` | PASS 594/594, 35 file. Lượt chạy bắt đầu trước chỉnh sửa cuối ở composition root. Các nhóm dùng trực tiếp wiring được chạy lại riêng trên diff cuối. |
| Backend integration trên diff cuối, cùng lệnh và lọc `redis-recovery notification-module account-deletion media-lifecycle chat-realtime` | PASS 43/43, 5 file |
| Backend `npm run typecheck`, `npm exec -- tsc --project tests/tsconfig.json`, `npm run build`, `npm exec -- prisma validate --config prisma7.config.ts` | PASS |
| Frontend `npm test -- --watch=false` | PASS 153/153 |
| Frontend `npm exec -- ngc --project tsconfig.app.json --noEmit`, `npm exec -- tsc --project tsconfig.spec.json --noEmit`, `npm run build -- --configuration production` | PASS |
| Chrome E2E | PASS 74/74 trên bảy nhóm. Hai nhóm cần chạy lại. |
| Hai lệnh audit trên mỗi package | PASS thu thập kết quả. Advisory còn lại nêu ở LR-17 |
| `npm ci --no-audit` ở Backend và Frontend | PASS. npm ghi cảnh báo chính sách install scripts hiện tại của máy, kiểm thử và build sau đó chạy được. |
| Prettier `--print-width 100 --check` trên TypeScript thay đổi, kiểm tra đường dẫn báo cáo và `git diff --check` | PASS |
| GitHub Actions trên nhánh này | NOT RUN, nhiệm vụ làm ở working tree |

Chrome 159.0.8154.59 chạy tuần tự trên cùng PostgreSQL test. Hai harness hiện có đọc cấu hình Backend local, dùng Redis DB 15 đã xác minh và storage/SMS/email giả hoặc local tùy luồng. Các lượt Chrome dùng FFmpeg/FFprobe local build `n8.1.3-35-gf1acb0a266-20261112` đã kiểm tra chạy được. Unit và database integration dùng bản pin hiện tại `n8.1.3-1018-g945159fc5b-20261130`.

Tại root, chạy `node --env-file=.video-tools/ci-pr32-monthly/video.env --require ./backend/node_modules/tsx/dist/cjs/index.cjs frontend/e2e/listing.cjs` với API/UI ở 3001/4201 và các flag bên dưới. Auth/User dùng `node frontend/e2e/auth-user.cjs` với API/UI/inspector ở 3002/4202/3102 qua `LOOPLY_E2E_*_PORT`.

| Kịch bản | Flag | Kết quả |
| --- | --- | --- |
| Listing Discovery/Detail | Mặc định | PASS 9/9 |
| Listing Management | `--management` | PASS 7/7 |
| Listing Follow | `--follow` | PASS 7/7 |
| Chat/Inbox | `--chat --chat-ui` | PASS 11/11, gồm server disconnect và HTTP 429 |
| Notification | `--chat --notifications` | PASS 6/6 khi chạy lại. Lượt đầu FAIL do timeout ở trạng thái chấp nhận đề xuất. |
| Reminder | `--chat --reminders` | PASS 6/6 |
| Auth/User | Harness riêng | PASS 28/28 khi chạy lại. Lượt đầu FAIL do lỗi đánh giá qua CDP sau bước Unfollow. |

Đã chạy nguyên hai harness ở lần lặp mà không đổi assertion. Các lượt lặp không được cộng vào tổng 74. Trong lúc chuẩn bị, một lượt chạy test đích chồng với `npm ci` nên thiếu package Redis khi import. Chạy tuần tự sau cài sạch đã qua. Trình duyệt khác và provider storage S3/R2 thật là NOT RUN.

## Rà soát kỹ thuật

| Quy tắc | Cách áp dụng |
| --- | --- |
| RULE-01 | Dùng reconnect của node-redis và logger đã có. Giữ thay đổi dependency trong lockfile. |
| RULE-02 | Phân biệt mã xử lý, mã transport và timestamp đã lưu. Dùng comment tiếng Việt cho các điểm lifecycle và fencing. |
| RULE-03 | Redis tiếp tục thuộc Auth. Notification và Account giữ worker riêng. Bootstrap quản lý vòng đời. |
| RULE-04 | Giữ transaction, retry, fencing, idempotency và contract API. |
| RULE-05 | Auth fail-closed, offline queue tắt, lỗi sau commit được cô lập. Chỉ ghi metadata đã chọn. |
| RULE-06 | Outage test trên Redis thật và worker test trên PostgreSQL thật, cùng kiểm chứng build và audit sau cài sạch. |
| RULE-07 | Diff tập trung ba finding. Các bản vá ngoài range được phân tích để chủ dự án quyết định riêng. |

## Việc để sau và đánh giá cuối

Các finding LR-07, LR-08, LR-11 đến LR-16 giữ phạm vi như trong [review](COMPREHENSIVE_CODE_REVIEW.md). Cảnh báo Vite config loader và cảnh báo pg đang chạy query chồng là thông tin đã gặp trong regression, cần đánh giá riêng nếu ảnh hưởng phiên bản kế tiếp.

Nhánh có thể được chủ dự án review. Hồi quy yêu cầu đã qua, gồm các lượt Chrome chạy lại. Cần quyết định chấp nhận rủi ro còn lại hoặc duyệt phương án cập nhật các chuỗi dependency trước khi xác nhận sẵn sàng tích hợp.
