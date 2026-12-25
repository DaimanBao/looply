import { Prisma, type PrismaClient } from "../generated/prisma/client";
import type { DatabaseTransaction } from "../shared/database/prisma";

type OutboxEventRef = { id: string; attempts: number };

export class OutboxConsumerRepository {
  /** Dùng chung giao thức outbox; module gọi truyền loại sự kiện, consumer và cột trả về tĩnh. */
  constructor(
    private readonly db: PrismaClient,
    private readonly options: {
      eventTypes: readonly string[];
      consumerName: string;
      returning: Prisma.Sql;
      retryCode: string;
    },
  ) {}

  /** Nhận một sự kiện đến hạn với SKIP LOCKED và lease hai phút; bên gọi tự parse payload đã tin cậy. */
  async claim(filterEventType?: string): Promise<unknown | null> {
    const types = Prisma.join(this.options.eventTypes.map((eventType) => Prisma.sql`${eventType}`));
    const rows = await this.db.$queryRaw<unknown[]>`
      UPDATE outbox_events SET status='PROCESSING',attempts=attempts+1,"lockedUntil"=NOW()+INTERVAL '2 minutes'
      WHERE id IN (SELECT id FROM outbox_events
        WHERE "eventType" IN (${types})
        AND (${filterEventType ?? null}::text IS NULL OR "eventType" = ${filterEventType ?? null})
        AND ((status IN ('PENDING','FAILED') AND ("nextRetryAt" IS NULL OR "nextRetryAt"<=NOW()))
          OR (status='PROCESSING' AND "lockedUntil"<NOW()))
        ORDER BY "createdAt", id FOR UPDATE SKIP LOCKED LIMIT 1)
      RETURNING ${this.options.returning}`;
    return rows.length ? rows[0] : null;
  }

  /** Hoàn tất có fencing theo attempts và ghi biên nhận cùng transaction; gọi strict để bắt lease cũ. */
  async complete(
    event: OutboxEventRef,
    tx: DatabaseTransaction,
    leaseError?: string,
  ): Promise<void> {
    const done = await tx.outboxEvent.updateMany({
      where: { id: event.id, attempts: event.attempts, status: "PROCESSING" },
      data: { status: "PROCESSED", processedAt: new Date(), lockedUntil: null, lastError: null },
    });
    if (leaseError && done.count !== 1) throw new Error(leaseError);
    if (done.count)
      await tx.processedEvent.upsert({
        where: {
          consumerName_eventId: {
            consumerName: this.options.consumerName,
            eventId: event.id,
          },
        },
        create: { consumerName: this.options.consumerName, eventId: event.id },
        update: {},
      });
  }

  /** Chặn job đã hủy và chủ lease bị thay thế trước mọi chuyển trạng thái. */
  async current(event: OutboxEventRef, tx: DatabaseTransaction): Promise<boolean> {
    return !!(await tx.outboxEvent.findFirst({
      where: { id: event.id, status: "PROCESSING", attempts: event.attempts },
      select: { id: true },
    }));
  }

  /** Lên lịch thử lại với backoff giới hạn; trả null khi lease đã bị chủ khác tiếp quản. */
  async fail(event: OutboxEventRef): Promise<Date | null> {
    const nextRetryAt = new Date(
      Date.now() + Math.min(3600, 2 ** Math.min(event.attempts, 12)) * 1000,
    );
    const result = await this.db.outboxEvent.updateMany({
      where: { id: event.id, attempts: event.attempts, status: "PROCESSING" },
      data: {
        status: "FAILED",
        lockedUntil: null,
        nextRetryAt,
        lastError: this.options.retryCode,
      },
    });
    return result.count === 1 ? nextRetryAt : null;
  }
}
