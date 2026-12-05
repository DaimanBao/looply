import { createServer } from "node:http";
import { createApp } from "./app";
import type { AppConfig } from "./config/environment";
import { createServerRuntime } from "./runtime/server-runtime";
import { createPrismaClient } from "./shared/database/prisma";
import { createLogger } from "./shared/logger/logger";
import type { AuthConfig } from "./config/auth-config";
import { createFeatures } from "./features";
import { CleanupLoop } from "./jobs/cleanup-loop";
import { attachChatRealtime } from "./modules/chat";

/** Khai báo rõ các phụ thuộc production; tài nguyên chỉ mở khi runtime.start() chạy. */
export function createBackend(config: AppConfig, authConfig: AuthConfig) {
  if (
    !config.http.corsCredentials ||
    authConfig.origins.some((origin) => !config.http.corsOrigins.includes(origin))
  )
    throw new Error("Auth cookie origins must be allowed by credentialed CORS configuration");
  const logger = createLogger(config.logLevel);
  const database = createPrismaClient(config);
  const features = createFeatures(database, authConfig, { logger });
  const cleanup = new CleanupLoop(
    features.cleanup,
    logger.child({ worker: "account-media-cleanup" }),
  );
  const app = createApp({ config: config.http, logger, featureRouters: features.routers });
  const server = createServer(app);
  const chatRealtime = attachChatRealtime(
    server,
    features.chat,
    features.sessions,
    authConfig.origins,
    features.notifications,
  );
  const chatCleanup = new CleanupLoop(
    features.chat.retention,
    logger.child({ worker: "chat-retention" }),
  );
  const notificationWorker = new CleanupLoop(
    features.notifications.worker,
    logger.child({ worker: "notification" }),
  );
  const runtime = createServerRuntime({
    server,
    database,
    logger,
    config,
    services: {
      /** Dừng reconnect và đóng websocket trước khi HTTP chờ các kết nối hoàn tất. */
      beforeStop() {
        features.redis.stopReconnecting();
        chatRealtime.stop();
      },
      /** Redis phải sẵn sàng trước khi nhận yêu cầu xác thực; worker chỉ chạy sau khi các phụ thuộc kết nối. */
      async start() {
        await features.redis.connect();
        cleanup.start();
        chatCleanup.start();
        notificationWorker.start();
      },
      /** Chờ worker hoàn tất thao tác storage/database trước khi ngắt Redis và Prisma. */
      async stop() {
        await cleanup.stop();
        await chatCleanup.stop();
        await notificationWorker.stop();
        await features.redis.close();
      },
    },
  });
  return { app, database, logger, runtime, features, server };
}
