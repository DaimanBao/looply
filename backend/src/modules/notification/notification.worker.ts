import { lockResources } from "../../shared/database/locks";
import type { NotificationEvents, NotificationChange } from "./notification.events";
import type {
  NotificationOutboxRepository,
  NotificationEvent,
} from "./notification-outbox.repository";
import { NotificationSourceService } from "./notification-source.service";
import type { Logger } from "pino";
import { warnJob } from "../../jobs/job-diagnostics";

export class NotificationWorker {
  /** Consumer giới hạn phạm vi, không đưa nghiệp vụ Notification vào Chat/Listing. */
  constructor(
    private readonly repository: NotificationOutboxRepository,
    private readonly events: NotificationEvents,
    private readonly logger?: Logger,
    private readonly sources = new NotificationSourceService(repository),
  ) {}

  /** Một claim được commit cùng Notification/receipt, chỉ emit sau persistence thành công. */
  async runOnce(): Promise<boolean> {
    const event = await this.repository.claim();
    if (!event) return false;
    let changes: NotificationChange[];
    try {
      changes = await this.process(event);
    } catch {
      const nextRetryAt = await this.repository.fail(event);
      // Chủ lease cũ không lên lịch retry và không phát cảnh báo lỗi xử lý.
      if (nextRetryAt) {
        warnJob(
          this.logger,
          {
            worker: "notification",
            eventId: event.id,
            eventType: event.eventType,
            attempt: event.attempts,
            operation: "process",
            code: "NOTIFICATION_RETRY",
            decision: "retry-scheduled",
            nextRetryAt,
          },
          "Notification processing failed",
        );
      }
      return true;
    }
    const deliveries = await Promise.all(changes.map((change) => this.events.changed(change)));
    const failedDeliveries = deliveries.reduce((total, failures) => total + failures, 0);
    if (failedDeliveries) {
      warnJob(
        this.logger,
        {
          worker: "notification",
          eventId: event.id,
          eventType: event.eventType,
          attempt: event.attempts,
          operation: "publish",
          code: "NOTIFICATION_DELIVERY_FAILED",
          decision: "durable-completion-kept",
          failedDeliveries,
        },
        "Notification realtime delivery failed",
      );
    }
    return true;
  }

  /** Khóa User trước recipient; nạp lại intents sau khóa chống race account cleanup/Block. */
  private process(event: NotificationEvent): Promise<NotificationChange[]> {
    return this.repository.db.$transaction(async (tx) => {
      const candidates = await this.sources.intents(event, tx);
      await lockResources(
        tx,
        candidates.flatMap((intent) => [`user:${intent.actorId}`, `user:${intent.recipientId}`]),
      );
      await lockResources(
        tx,
        candidates.map((intent) => `notification:${intent.recipientId}`),
      );
      const processed = await tx.processedEvent.findUnique({
        where: { consumerName_eventId: { consumerName: "notification", eventId: event.id } },
      });
      const changes: NotificationChange[] = [];
      if (!processed) {
        // Không mở rộng tập actor/recipient đã khóa nếu nguồn thay đổi giữa hai lượt đọc.
        const lockedPairs = new Set(
          candidates.map(({ actorId, recipientId }) => `${actorId}:${recipientId}`),
        );
        const intents = await this.sources.intents(event, tx);
        for (const intent of intents) {
          if (!lockedPairs.has(`${intent.actorId}:${intent.recipientId}`)) continue;
          if (!(await this.repository.allowed(intent, tx))) continue;
          const id = await this.repository.persist(intent, event, tx);
          if (id) changes.push({ recipientId: intent.recipientId, notificationId: id });
        }
      }
      await this.repository.complete(event, tx);
      return changes;
    });
  }
}
