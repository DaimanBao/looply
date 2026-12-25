import { z } from "zod";
import { Prisma, type PrismaClient } from "../generated/prisma/client";
import type { DatabaseTransaction } from "../shared/database/prisma";
import { OutboxConsumerRepository } from "./outbox-consumer.repository";

const eventSchema = z.object({
  id: z.uuid(),
  aggregateId: z.uuid(),
  eventType: z.enum(["account.delete", "media.cleanup"]),
  payload: z.unknown(),
  attempts: z.number().int(),
});
export type CleanupEvent = z.infer<typeof eventSchema>;
export class CleanupRepository {
  private readonly consumer: OutboxConsumerRepository;

  /** Tái sử dụng các trường lease/retry và biên nhận sự kiện của outbox hiện có. */
  constructor(private readonly db: PrismaClient) {
    this.consumer = new OutboxConsumerRepository(db, {
      eventTypes: ["account.delete", "media.cleanup"],
      consumerName: "account-media-cleanup",
      returning: Prisma.sql`id,"aggregateId","eventType",payload,attempts`,
      retryCode: "CLEANUP_RETRY",
    });
  }

  /** Nhận tối đa một sự kiện đến hạn; lượt dành cho Media vẫn dùng cùng lease và backoff. */
  async claim(eventType?: CleanupEvent["eventType"]): Promise<CleanupEvent | null> {
    const row = await this.consumer.claim(eventType);
    return row ? eventSchema.parse(row) : null;
  }

  /** Ghi hoàn tất và biên nhận nguyên tử; chủ lease cũ không thể xác nhận lượt nhận mới hơn. */
  async complete(event: CleanupEvent): Promise<void> {
    await this.db.$transaction((tx) => this.consumer.complete(event, tx));
  }

  /** Chặn job đã hủy và chủ lease bị thay thế trước mọi chuyển trạng thái User không thể đảo ngược. */
  async current(event: CleanupEvent, tx: DatabaseTransaction): Promise<boolean> {
    return this.consumer.current(event, tx);
  }

  /** Thử lại với backoff giới hạn và mã lỗi an toàn cố định, không chứa storage key hay nội dung exception. */
  async fail(event: CleanupEvent): Promise<Date | null> {
    return this.consumer.fail(event);
  }
}
