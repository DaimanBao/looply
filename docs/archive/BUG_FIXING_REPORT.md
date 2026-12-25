# Báo cáo sửa lỗi và ổn định MVP Looply

## Tóm tắt

**COMPLETE** · Đã sửa và kiểm chứng cả sáu finding. Toàn bộ kiểm tra hồi quy yêu cầu trong môi trường local đều đạt.

- Nhánh làm việc là `fix/mvp-stability`, tạo từ `develop` tại commit `6feb301e4e2121a5937505f47a49d2a5b02f3287`. Working tree ban đầu sạch.
- Phạm vi gồm LR‑01, LR‑05, LR‑02, LR‑03, LR‑10 và LR‑09. Cả sáu giả thuyết đều tái hiện được qua test hoặc kết hợp test với truy vết đường thực thi.
- Báo cáo review xuất hiện trong workspace ở lượt kiểm tra cuối. Sáu finding đã được đối chiếu với báo cáo trước khi bàn giao. Commit được review là `a2dae0f`, tổ tiên của commit xuất phát. Việc tái hiện dùng mã thực thi và test tại nhánh hiện tại. [Comprehensive Code Review](COMPREHENSIVE_CODE_REVIEW.md) · [Engineering Guidelines](ENGINEERING_GUIDELINES.md) · [Refactoring Report](REFACTORING_REPORT.md) · [OpenAPI](api/openapi.json) · [Schema thực thi](../backend/prisma/schema.prisma)

## Phát hiện và cách sửa

### LR‑01 — Socket.IO sau HTTP 429

**FIXED AND VERIFIED**

Trước khi sửa, hai đường `UNAUTHENTICATED` khi handshake và `io server disconnect` đều dừng sau một lần refresh nhận 429. Phiên Angular vẫn hợp lệ trong bộ nhớ, nhưng socket không gửi lần kết nối tiếp theo. Test trước sửa xác nhận cả hai đường đều thiếu request tiếp theo khi hết thời gian chờ. [Socket.IO client lifecycle](https://socket.io/docs/v4/client-socket-instance/#disconnect)

Mỗi phiên đang mất kết nối dùng một lượt phục hồi duy nhất, kể cả khi token mới mở socket khác. Socket chờ `Retry-After` dạng số giây hoặc HTTP-date và dùng backoff ngắn khi không đọc được header. Sau refresh thành công, effect mở socket với access token mới, hoặc socket chủ động kết nối lại nếu JWT giống hệt. Callback connect kết thúc lượt phục hồi và đồng bộ lại Chat, Inbox, Notification. Cleanup hủy timer/subscription, còn kiểm tra token và phiên chặn callback cũ. Test bao phủ 429 liên tiếp, socket mới vẫn bị từ chối, logout, đổi tài khoản, 401, hai dạng header và refresh thành công. Sau ba lần thử lại hoặc khi header yêu cầu chờ quá năm phút, giao diện báo lỗi kết nối và giữ phiên hợp lệ. [ChatRealtime](../frontend/src/app/features/chat/state/chat-realtime.ts) · [Regression tests](../frontend/src/app/features/chat/state/chat-realtime.spec.ts)

Chrome chạy với gateway Socket.IO thật và chèn đúng một response 429 có `Retry-After: 2` qua CDP. Tab giữ nguyên hội thoại khi chờ, refresh lần sau đi qua API thật, và tin gửi sau reconnect xuất hiện qua invalidation. Bản nháp vẫn còn. [Kịch bản Chat trên Chrome](../frontend/e2e/chat-ui.cjs)

### LR‑05 — Cách ly cache hồ sơ

**FIXED AND VERIFIED**

Ba ca mới cho thấy dữ liệu đã cache vẫn đọc được ngay sau logout, logout rồi login trong cùng lượt cập nhật hoặc login trực tiếp tài khoản khác. Effect cũ chỉ xóa cache khi quan sát trạng thái guest. Kiểm tra generation sẵn có chặn response đến muộn, nhưng không bảo vệ dữ liệu đã cache trước đó.

`ProfileStore` dùng `linkedSignal` theo generation của `SessionService`. Các trang chỉ đọc signal và gọi `invalidate()` khi cần tải lại. Refresh trong cùng phiên giữ cache. Response đọc hoặc thay đổi thuộc phiên trước bị từ chối trước khi ghi cache. Bảy ca Profile kiểm tra cách ly đồng bộ, response trễ và cache qua một lần rotation. Ca Username chuyển thẳng từ A sang B, xác nhận ngày cooldown cũ không xuất hiện khi request của B đang chờ hoặc trả 503. Tần suất tải hồ sơ theo từng trang giữ cơ chế hiện có. [ProfileStore](../frontend/src/app/features/user/state/profile.store.ts) · [Profile tests](../frontend/src/app/features/user/state/profile.store.spec.ts) · [Username tests](../frontend/src/app/features/user/pages/username.page.spec.ts)

### LR‑02 — Mất invalidation hội thoại trong một đợt sự kiện

**FIXED AND VERIFIED**

Hai test ban đầu phát callback theo thứ tự A rồi B, và reconnect rồi B. Angular gộp lần cập nhật signal khiến trang đang ở A chỉ thấy ID B. Kết quả là trang bỏ qua lần tải cần thiết dù Inbox đã nhận revision.

`ChatRealtime` phát từng ID qua RxJS. Trang lọc ID đang mở trước khi chuyển sang signal, giữ một lần tải khi nhiều sự kiện liên quan đến trong cùng lượt Angular. Reconnect vẫn gửi tín hiệu tải lại chung. Inbox tiếp tục nghe revision tổng và gộp lần tải theo cơ chế cũ. Trang chỉ tự chọn nhóm Inbox khi mở đích hội thoại hoặc tin được liên kết. Invalidation đến sau giữ bộ lọc đã chọn. Test bao phủ nhiều ID, sự kiện trùng, reconnect, tài khoản đổi giữa chừng và giữ nhóm Inbox. [ChatRealtime](../frontend/src/app/features/chat/state/chat-realtime.ts) · [ConversationPage](../frontend/src/app/features/chat/pages/conversation.page.ts) · [Regression tests](../frontend/src/app/features/chat/state/chat-realtime.spec.ts)

### LR‑03 — Listing dừng phân trang sớm

**FIXED AND VERIFIED**

Trên PostgreSQL thật, hai bài bị ẩn ở connection khác giữa bước chọn `limit + 1` ứng viên và bước hydrate. Bản cũ trả một bài rồi báo hết, dù sau biên còn hai bài hợp lệ. Khi tất cả ứng viên của lô đầy biến mất, bản cũ cũng trả trang rỗng với cursor cuối.

Service cho phép tối đa ba lần đọc cùng biên khi lô đầy bị mất ứng viên. Mỗi lần giữ query, viewer, scope, `asOf`, seed và truy vấn visibility ở bước hydrate. Đọc lại cùng biên giúp cursor v1 chỉ chứa dữ liệu từ bài cuối đã trả. Giá trị sắp xếp vẫn lấy từ PostgreSQL. Khi cả ba lần đều gặp thay đổi, API trả 503 theo response lỗi đã định nghĩa để client thử lại trang đó. Test xác minh trang đầu được bù đủ, cursor đi tiếp tới trang cuối, trang rỗng thật sự, dữ liệu đã ẩn và giới hạn ba lượt khi thay đổi kéo dài. Backend không hứa snapshot xuyên nhiều request. [ListingDiscoveryService](../backend/src/modules/listing/listing-discovery.service.ts) · [PostgreSQL integration](../backend/tests/integration/listing-discovery.test.ts)

### LR‑10 — Refresh token giữa nhiều tab

**FIXED AND VERIFIED**

Backend dùng compare-and-swap trên hash cookie cũ. Integration gửi đồng thời hai request cùng cookie nhận 200 và 401, phù hợp chính sách reject replay. Frontend trước đó chỉ chia sẻ refresh trong một tab. Hai test bổ sung cũng xác nhận tab cũ vẫn gửi logout với cookie vừa bị tab khác thay và vẫn giữ quyền cục bộ khi marker đổi.

Frontend dùng Web Locks để tuần tự hóa các thao tác với cookie thuộc cùng origin. HTTP timeout và timeout khi đợi khóa giới hạn thời gian chờ. Nếu tab đóng, trình duyệt tự giải phóng khóa. Login, đăng ký, logout, password reset và yêu cầu xóa tài khoản ghi một marker ngẫu nhiên khi cookie thay đổi. Rotation giữ nguyên marker. Tab cũ tự xóa state khi thấy marker mới và kiểm tra lại marker sau khi lấy khóa, kể cả khi sự kiện storage chưa đến. Khi refresh trả về JWT của phiên khác, frontend so khớp claim `sid` với JWT trước đó để từ chối response. Backend vẫn chịu trách nhiệm xác thực, phân quyền và thu hồi.

Local storage chỉ chứa UUID ngẫu nhiên, refresh token nằm trong HttpOnly cookie, access token nằm trong bộ nhớ. Đường gửi yêu cầu xóa tài khoản lấy khóa sau preflight refresh để tránh khóa lồng nhau. Các route đang dùng guard xác thực đưa tab về trang đăng nhập khi mất quyền. Chrome kiểm chứng hai tab hết hạn cùng lúc xếp hàng trên khóa thật và cả hai refresh thành công khi tab giữ khóa đóng. Test tiếp tục đổi tài khoản và logout, xác nhận tab cũ tự rời trang riêng và chỉ nhận tài khoản mới khi khôi phục tường minh. Integration Auth vẫn kiểm tra reject replay và thu hồi phiên. Điều phối liên tab dựa vào Web Locks và storage cùng origin. Khi trình duyệt chặn các API đó, ứng dụng vẫn dùng cơ chế Auth hiện có, với bảo đảm liên tab phụ thuộc khả năng trình duyệt. [Web Locks specification](https://w3c.github.io/web-locks/)

File chính và kiểm chứng gồm [SessionCookie](../frontend/src/app/core/auth/session-cookie.ts), [SessionService](../frontend/src/app/core/auth/session.service.ts), [Auth interceptor](../frontend/src/app/core/auth/auth.interceptor.ts), [Auth API](../frontend/src/app/features/auth/data-access/auth.api.ts), [User API](../frontend/src/app/features/user/data-access/user.api.ts), [App](../frontend/src/app/app.ts), [unit](../frontend/src/app/core/auth/session.service.spec.ts), [Auth integration](../backend/tests/integration/auth-security.test.ts) và [Chrome Auth/User](../frontend/e2e/auth-user.cjs).

### LR‑09 — Media tạm hết hạn khi hàng đợi còn tải

**FIXED AND VERIFIED**

Worker cũ chỉ quét TEMP khi không claim được job. Với 24 job account đến hạn và mỗi lượt giới hạn 10 job, test PostgreSQL xác nhận job Media hết hạn chưa được tạo ở lượt đầu.

Mỗi poll của worker Account/Media quét lô TEMP theo giới hạn cũ và có thể dành một suất trong 10 suất cho job Media đến hạn. Các suất còn lại đi qua hàng đợi chung. Cùng cơ chế lease, fencing, retry/backoff và `FOR UPDATE SKIP LOCKED` phục vụ cả hai đường. Quá trình xóa vẫn claim dưới khóa User/Media và kiểm tra reference trước khi thao tác storage. Test chạy hai lượt worker thật trên PostgreSQL. Lượt đầu gặp lỗi storage và ghi retry bền vững, lượt sau xử lý thành công với đúng hai attempts và chỉ một job. Mỗi lượt hoàn tất chín job account. Asset ATTACHED vẫn giữ bytes và metadata. Các ca khác kiểm tra race attach/cleanup, Message reference và xóa idempotent. Suất ưu tiên giúp Media nhận lượt khi backlog Account còn dài. Thời gian xóa vật lý vẫn phụ thuộc số job Media đến hạn, storage và backoff. [CleanupLoop](../backend/src/jobs/cleanup-loop.ts) · [AccountCleanup](../backend/src/modules/user/deletion/deletion.worker.ts) · [Claim repository](../backend/src/jobs/cleanup.repository.ts) · [Media lifecycle integration](../backend/tests/integration/media-lifecycle.test.ts)

## Kiểm chứng hồi quy

Đã kiểm tra trực tiếp `current_database() = looply_test`, schema `public`, PostgreSQL 17.11 và bảy migration hoàn tất. Redis loopback DB 15 khớp `CLIENT INFO` và trả `PONG`. FFmpeg và FFprobe chạy thực tế trên build `n8.1.3-35-gf1acb0a266-20261112`. Browser và integration chạy tuần tự trên DB test. Harness Chrome dùng fixture tổng hợp, SMS/email giả và storage riêng. Node chạy phiên bản 24.22.2.

| Kiểm tra                           | Lệnh đã chạy                                                                                                                                                   | Kết quả                        |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Backend unit                       | Trong `backend`, `node --env-file=.env --env-file=../.video-tools/video.env node_modules/vitest/vitest.mjs run`                                                | **PASS**, 168/168              |
| Backend Core API                   | Trong `backend`, `npm run test:api`                                                                                                                            | **PASS**, 23/23                |
| PostgreSQL và Redis integration    | Trong `backend`, lệnh Vitest trên kèm `--config vitest.integration.config.ts`                                                                                  | **PASS**, 591/591 trên 34 file |
| Backend typecheck, build và Prisma | `npm run typecheck`, `npm exec -- tsc --project tests/tsconfig.json`, `npm run build`, `npm exec -- prisma validate --config prisma7.config.ts`                | **PASS**                       |
| Frontend unit/component            | Trong `frontend`, `npm test -- --watch=false`                                                                                                                  | **PASS**, 153/153 trên 45 file |
| Frontend typecheck và build        | `npm exec -- ngc --project tsconfig.app.json --noEmit`, `npm exec -- tsc --project tsconfig.spec.json --noEmit`, `npm run build -- --configuration production` | **PASS**                       |

Lượt `npm test` Backend đầu tiên thiếu FFmpeg/FFprobe trong môi trường tiến trình và có sáu ca trả 503. Chạy lại với hai env file đã xác minh đạt toàn bộ. Typecheck test Backend cũng phát hiện mảng fixture Listing thiếu kiểu tường minh trong callback. Sau khi bổ sung kiểu từ hàm fixture, typecheck, build và Prisma validate đều đạt. Cảnh báo Vite config loader và pg query chồng lấn vẫn xuất hiện.

Chrome 159.0.8154.34 đạt **74/74** kiểm tra trên bảy nhóm. Harness Listing chạy với cổng API/UI 3001/4201. Lệnh tại root là `node --env-file=.video-tools/video.env --require ./backend/node_modules/tsx/dist/cjs/index.cjs frontend/e2e/listing.cjs` với các flag dưới đây.

| Kịch bản Chrome             | Flag hoặc lệnh                                                                                | Kết quả         |
| --------------------------- | --------------------------------------------------------------------------------------------- | --------------- |
| Listing Discovery và Detail | Mặc định                                                                                      | **PASS**, 9/9   |
| Listing Management          | `--management`                                                                                | **PASS**, 7/7   |
| Listing Follow              | `--follow`                                                                                    | **PASS**, 7/7   |
| Chat và Inbox               | `--chat --chat-ui`                                                                            | **PASS**, 11/11 |
| Notification                | `--chat --notifications`                                                                      | **PASS**, 6/6   |
| Reminder                    | `--chat --reminders`                                                                          | **PASS**, 6/6   |
| Auth/User                   | `node frontend/e2e/auth-user.cjs` với API/UI/inspector 3002/4202/3102 qua `LOOPLY_E2E_*_PORT` | **PASS**, 28/28 |

Sau rà soát giới hạn phục hồi socket, chạy lại toàn bộ unit/component, typecheck và production build Frontend. Ba nhóm Chrome chịu ảnh hưởng trực tiếp gồm Chat/Inbox, Notification và Reminder đều đạt lại 23/23 kiểm tra. Các lượt lặp không được cộng vào tổng 74 kiểm tra.

Trong lượt bổ sung ca Chrome 429, test Chat ban đầu dừng trước khi đến 429 vì viewport cuộn về cuối lúc layout vừa thay đổi. Screenshot xác nhận tin vẫn đến. Harness sau đó chờ viewport ổn định và kiểm tra vị trí đọc trước khi gửi tin mới. Lượt cuối đạt 11/11, gồm assertion giữ vị trí, nhận tin sau 429 và giữ bản nháp. Frontend test typecheck và unit/component đạt lại sau khi thêm ca Username.

Prettier `--check` trên các file thuộc bản sửa, kiểm tra liên kết tương đối trong báo cáo và `git diff --check` đều **PASS**. Bản review đầu vào được giữ nguyên.

## Rà soát kỹ thuật

1. **RULE‑01** dùng signal, RxJS, Web Locks, query và worker đã có. Các lượt retry, poll và lô dữ liệu có giới hạn.
2. **RULE‑02** ghi rõ giới hạn, ownership của response/cookie và đường giải phóng tài nguyên. Comment mới giải thích các điểm đồng thời bằng tiếng Việt.
3. **RULE‑03** giữ Modular Monolith. Browser lock ở Auth core, invalidation ở Chat, truy vấn phân trang và job lease ở module tương ứng.
4. **RULE‑04** giữ thứ tự keyset, filter quyền, kiểm tra visibility lúc hydrate, transaction và các reference guard trước object deletion.
5. **RULE‑05** giữ giới hạn API, rotation, reject replay và thu hồi phía server. Browser chỉ lưu marker ngẫu nhiên.
6. **RULE‑06** dùng test tái hiện trước sửa, kiểm tra concurrency với PostgreSQL/Redis thật và chạy các luồng người dùng trên Chrome.
7. **RULE‑07** giữ thay đổi tập trung ở sáu finding và các caller liên quan. Schema, migrations, OpenAPI, dependencies và workflow CI giữ nguyên.

## Giới hạn và hạng mục để sau

- Chrome local là trình duyệt được kiểm chứng. Trình duyệt khác, browser CI và storage S3/R2 thật **NOT RUN**. Integration sử dụng PostgreSQL/Redis thật và storage fixture tại ranh giới cần điều khiển lỗi.
- LR‑04, LR‑06 đến LR‑08 và LR‑11 đến LR‑17 được giữ trong phạm vi công việc sau. Pin FFmpeg hằng ngày trên CI thuộc LR‑07 và vẫn phụ thuộc vòng đời bản phát hành upstream.

## Đánh giá cuối

Nhánh `fix/mvp-stability` sẵn sàng để chủ dự án review. Toàn bộ bản sửa nằm trong working tree và `HEAD` vẫn ở commit xuất phát. Gate CI trên commit mới còn chờ chủ dự án thực hiện trong quy trình tích hợp.
