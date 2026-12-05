import type { Logger } from "pino";

type JobWarning = {
  worker: "notification" | "account-media-cleanup";
  eventId: string;
  eventType: string;
  attempt: number;
  operation: string;
  code: string;
} & (
  | { decision: "retry-scheduled"; nextRetryAt: Date }
  | { decision: "durable-completion-kept"; failedDeliveries: number }
);

/** Chỉ ghi metadata đã chọn, và lỗi ghi log không được thay đổi kết quả job đã lưu. */
export function warnJob(logger: Logger | undefined, fields: JobWarning, message: string): void {
  try {
    logger?.warn(fields, message);
  } catch {
    // Sink log có thể hỏng độc lập với việc lưu hoặc xử lý job.
  }
}
