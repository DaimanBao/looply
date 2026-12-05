import { z } from "zod";
import type { DeletionRepository } from "./deletion.repository";
import type { CleanupRepository, CleanupEvent } from "../../../jobs";
import type { CredentialService, SessionService } from "../../auth";
import type { MediaCleanupService } from "../../media";
import type { Logger } from "pino";
import { warnJob } from "../../../jobs/job-diagnostics";

export class AccountCleanup {
  /** Giữ xóa object ngoài transaction database, tiếp tục theo trạng thái vòng đời/media hiện có. */
  constructor(
    private readonly accounts: DeletionRepository,
    private readonly jobs: CleanupRepository,
    private readonly media: MediaCleanupService,
    private readonly credentials: CredentialService,
    private readonly sessions: SessionService,
    private readonly logger?: Logger,
  ) {}

  /** Luôn phát hiện upload hết hạn và dành một lượt Media, kể cả khi hàng đợi account chưa rỗng. */
  async runBeforeBatch(): Promise<boolean> {
    await this.media.expired();
    return this.runOnce("media.cleanup");
  }

  /** Xử lý một sự kiện; lỗi trở thành retry bền vững thay vì báo DELETED thành công sai. */
  async runOnce(eventType?: CleanupEvent["eventType"]): Promise<boolean> {
    const event = await this.jobs.claim(eventType);
    if (!event) return false;
    let operation: "delete-account" | "delete-media" | "complete" =
      event.eventType === "account.delete" ? "delete-account" : "delete-media";
    try {
      if (event.eventType === "account.delete") await this.deleteAccount(event);
      else
        await this.media.detached(
          z.object({ mediaId: z.uuid() }).parse(event.payload).mediaId,
          event.aggregateId,
        );
      operation = "complete";
      await this.jobs.complete(event);
    } catch (error) {
      const nextRetryAt = await this.jobs.fail(event);
      if (nextRetryAt) {
        warnJob(
          this.logger,
          {
            worker: "account-media-cleanup",
            eventId: event.id,
            eventType: event.eventType,
            attempt: event.attempts,
            operation,
            code: error instanceof z.ZodError ? "CLEANUP_INVALID_PAYLOAD" : "CLEANUP_RETRY",
            decision: "retry-scheduled",
            nextRetryAt,
          },
          "Cleanup processing failed",
        );
      }
    }
    return true;
  }

  /** Xác nhận đúng yêu cầu trước chuyển trạng thái không thể đảo ngược; sự kiện hủy cũ không xóa yêu cầu tài khoản sau. */
  private async deleteAccount(event: CleanupEvent): Promise<void> {
    const requestedAt = new Date(
      z.object({ requestedAt: z.iso.datetime() }).parse(event.payload).requestedAt,
    );
    const run = await this.accounts.transaction(async (tx) => {
      await this.accounts.lock(event.aggregateId, tx);
      if (!(await this.jobs.current(event, tx))) return false;
      let user = await this.accounts.user(event.aggregateId, tx);
      if (!user || user.status === "ACTIVE") return false;
      if (user.status === "PENDING_DELETION") {
        if ((await this.accounts.start(user.id, requestedAt, tx)).count !== 1) return false;
        user = await this.accounts.user(user.id, tx);
      }
      if (
        !user ||
        (user.status === "DELETING" &&
          user.deletionRequestedAt?.getTime() !== requestedAt.getTime())
      )
        return false;
      await this.accounts.prepare(user.id, tx);
      await this.media.prepareAccount(user.id, tx);
      await this.sessions.revokeAll(user.id, tx);
      return true;
    });
    if (!run) return;
    await this.media.account(event.aggregateId);
    await this.accounts.transaction(async (tx) => {
      await this.accounts.lock(event.aggregateId, tx);
      const current = await this.accounts.user(event.aggregateId, tx);
      if (!current || !["DELETING", "DELETED"].includes(current.status))
        throw new Error("Invalid cleanup state");
      await this.media.assertAccountClean(current.id, tx);
      await this.credentials.eraseForDeletion(current.id, tx);
      await this.accounts.finish(current.id, tx);
    });
  }
}
