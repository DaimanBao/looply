import { createClient } from "redis";
import type { Logger } from "pino";
import { unavailable } from "../auth.errors";

export interface ScriptStore {
  eval(script: string, keys: string[], arguments_: string[]): Promise<unknown>;
}
export class RedisStore implements ScriptStore {
  private readonly client;
  private readonly database: number;
  private started = false;
  private stopping = false;
  private recovering = false;

  /** Giữ credential và chẩn đoán kết nối lại ngoài lỗi công khai và log. */
  constructor(url: string, logger?: Logger) {
    this.database = Number(new URL(url).pathname.slice(1) || "0");
    this.client = createClient({
      url,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: 5000,
        /** Khởi động fail-fast; sau đó để node-redis giữ một vòng retry với backoff và jitter. */
        reconnectStrategy: (retries) =>
          this.started && !this.stopping
            ? Math.min(2000, 50 * 2 ** retries) + Math.floor(Math.random() * 200)
            : false,
      },
    });
    this.client.on("error", () => {
      if (!this.started || this.stopping || this.recovering) return;
      this.recovering = true;
      logger?.warn({ code: "REDIS_CONNECTION_LOST" }, "Redis connection lost");
    });
    this.client.on("ready", () => {
      // Node-redis hoàn tất AUTH/SELECT theo URL trước khi phát ready trên mỗi kết nối.
      if (!this.recovering) return;
      this.recovering = false;
      logger?.info({ code: "REDIS_CONNECTION_RESTORED" }, "Redis connection restored");
    });
  }

  /** Kết nối tường minh khi khởi động, không tạo tác dụng phụ khi import module. */
  async connect(): Promise<void> {
    try {
      await this.client.connect();
      const info = await this.client.sendCommand(["CLIENT", "INFO"]);
      if (
        !this.client.isReady ||
        typeof info !== "string" ||
        !new RegExp(`(?:^| )db=${this.database}(?: |$)`).test(info)
      ) {
        throw unavailable();
      }
      this.started = true;
    } catch {
      await this.close();
      throw unavailable();
    }
  }

  /** Thực thi nguyên tử Lua của ứng dụng trên các khóa; sự cố luôn từ chối công việc xác thực. */
  async eval(script: string, keys: string[], arguments_: string[]): Promise<unknown> {
    if (!this.started || !this.client.isReady) throw unavailable();
    try {
      return await this.client.eval(script, { keys, arguments: arguments_ });
    } catch {
      throw unavailable();
    }
  }

  /** Dừng retry lúc bắt đầu shutdown, giữ kết nối tốt cho yêu cầu HTTP đang được drain. */
  stopReconnecting(): void {
    this.stopping = true;
    if (!this.client.isReady) this.client.destroy();
  }

  /** Đóng client; Redis đã ngắt không được trì hoãn shutdown. */
  async close(): Promise<void> {
    this.started = false;
    this.recovering = false;
    this.client.destroy();
  }
}
