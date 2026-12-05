# Looply — Tech Stack (Đồ án 1)

> Nguồn tham chiếu công nghệ dành cho AI Agent. Chỉ mô tả công nghệ, vai trò và ràng buộc; **không chứa hướng dẫn cài đặt**. Trạng thái “đã chọn” không đồng nghĩa đã triển khai hoặc kiểm thử thành công.

## Kiến trúc và nền tảng

- **Kiến trúc:** Modular Monolith; một sản phẩm, Backend Express.js và Frontend Angular tách biệt.
- **Runtime / quản lý gói:** Node.js 24, npm; lưu và tôn trọng `package-lock.json`.
- **Ngôn ngữ:** TypeScript cho cả Backend và Frontend.
- **Database:** PostgreSQL **17**, development chạy bằng Docker; Prisma **7.10.1**. `looply_dev`, `looply_test`, `looply_prod` phải tách biệt; production dùng PostgreSQL Docker volume bền vững. Chi tiết môi trường xem [`database/README.md`](database/README.md).
- **Triển khai:** Docker / Docker Compose; GitHub Actions cho CI.

## Backend

| Chức năng | Công nghệ |
|---|---|
| HTTP / REST API | Express.js 5 |
| ORM / PostgreSQL | Prisma 7.10.1, `@prisma/client`, `@prisma/adapter-pg`, `pg` |
| Auth / Security | `argon2`, `jose`, `google-auth-library`, `express-rate-limit`, `helmet`, `cors` |
| Validation | `zod` |
| Upload / xử lý ảnh | Byte thô `application/octet-stream`, staging riêng và `sharp` |
| Xác thực video | FFprobe/FFmpeg CLI nhánh 8.1, cùng release/source commit cho Windows/Linux x64. Phiên bản build và SHA-256 được pin trong `scripts/setup-video-tools.mjs`. Không npm wrapper hoặc transcoding. Setup/vận hành thuộc Backend README. |
| Realtime chat / notification | `socket.io` |
| Logging / config | `pino`, `pino-http`, `dotenv` |
| API contract / tài liệu | OpenAPI 3.1, đặc tả trong `docs/api/openapi.json` |
| Object storage client | `@aws-sdk/client-s3` trên Backend, không phát hành URL storage cho client |
| Background jobs | PostgreSQL outbox + Node.js worker |
| Trạng thái tạm và rate limit | Redis 7.4, client `redis` 6.3.1. OTP, re-auth, nonce, rate limit Auth, Chat presence và lượt hiển thị Reminder theo phiên |
| Tests | Vitest, `@vitest/coverage-v8`, Supertest |
| Development / code quality | `tsx`, TypeScript compiler và Prettier |

## Frontend

Chat/Notification MVP khóa `socket.io` và `socket.io-client` ở **4.8.1**, dùng chung server/namespace `/chat`, một Backend process; không thêm Redis adapter/fanout phân tán. Notification dùng PostgreSQL outbox và presence heartbeat trong process; [contract](api/NOTIFICATION_DESIGN.md).

| Chức năng | Công nghệ |
|---|---|
| Framework | Angular 21, TypeScript |
| Routing / API | Angular Router, HttpClient |
| State / forms | Angular Signals, Reactive Forms, RxJS |
| UI / styles | Angular Standalone Components và SCSS |
| Realtime | `socket.io-client` |
| API types | DTO/decoder TypeScript theo OpenAPI |
| Unit / component tests | Angular TestBed và test runner tương thích Angular 21 (ưu tiên cấu hình CLI) |
| E2E | Chrome DevTools Protocol qua WebSocket của Node.js 24 |
| Code quality | Angular compiler, TypeScript compiler và Prettier |

## Tích hợp chưa chốt nhà cung cấp

- **SMS OTP:** dùng interface/adapter `SmsProvider`; chưa chọn dịch vụ SMS tại Việt Nam. Mock/fake chỉ dùng cho test hoặc demo có ghi rõ, không giả định là xác minh SMS thật.
- **Media storage:** ưu tiên Cloudflare R2, giao thức S3-compatible; chưa chốt tài khoản, bucket, chính sách và chi phí.
- **SSR/SSG:** chưa chốt; ưu tiên Angular client-rendered khi khởi tạo, xem xét lại nếu cần SEO bài đăng.

## Quy tắc cho Agent

- Phạm vi chỉ **Đồ án 1**: Auth, User, Listing, Media, Chat, Transaction Proposal, Notification, Reminder; không triển khai Admin Java/Spring Boot của Đồ án 2.
- Không tự thêm/thay thế framework, thư viện lớn, nhà cung cấp dịch vụ hoặc nâng major version khi chưa được duyệt.
- Không dùng NgRx, RabbitMQ hay microservices nếu chưa có yêu cầu mới. Giữ phạm vi Redis theo các luồng hiện tại trong bảng Backend.
- Giữ REST API contract đồng bộ giữa Backend/Frontend; kiểm tra build, test và tích hợp thực tế, không coi việc cài dependency là hoàn thành chức năng.
- Quy tắc nghiệp vụ xem trong `requirements/`; cấu trúc code xem trong `structures/`; quy trình xem trong `workflows/DEVELOPMENT_WORKFLOW.md`.

Các dependency bổ sung được duyệt cho Auth/User được khóa chính xác: `argon2` 0.45.2, `jose` 6.2.17, `google-auth-library` 11.3.4, `redis` 6.3.1, `sharp` 0.35.5 và `@aws-sdk/client-s3` 3.1167.0. Giữ nguyên phiên bản dependency cũ, đặc biệt Prisma 7.10.1. HTTP gateway là adapter cấu hình riêng cho SMS/email; storage local chỉ development/test, production dùng S3-compatible cấu hình thực tế. Không thêm dependency/hệ thống backup.
