import { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client";
import type { DatabaseTransaction } from "../../shared/database/prisma";
import { visibleUserWhere } from "../user";
import { OutboxConsumerRepository } from "../../jobs/outbox-consumer.repository";

const claimedEvent = z.object({
  id: z.uuid(),
  eventType: z.enum(["chat.message.created", "chat.proposal.resolved", "listing.updated"]),
  aggregateId: z.uuid(),
  payload: z.unknown(),
  attempts: z.number().int(),
  createdAt: z.date(),
});
export type NotificationEvent = z.infer<typeof claimedEvent>;
export type NotificationIntent = {
  recipientId: string;
  actorId: string;
  conversationId: string;
  listingId: string | null;
  proposalId: string | null;
  messageId: string | null;
  type: "MESSAGE" | "TRANSACTION" | "LISTING_UPDATED";
  eventKey: string | null;
};

export class NotificationOutboxRepository {
  private readonly consumer: OutboxConsumerRepository;

  /** Chỉ sở hữu ba loại sự kiện Notification, không tranh job account/media/retention. */
  constructor(readonly db: PrismaClient) {
    this.consumer = new OutboxConsumerRepository(db, {
      eventTypes: ["chat.message.created", "chat.proposal.resolved", "listing.updated"],
      consumerName: "notification",
      returning: Prisma.sql`id,"eventType","aggregateId",payload,attempts,"createdAt"`,
      retryCode: "NOTIFICATION_RETRY",
    });
  }

  /** SKIP LOCKED và attempts cấp lease độc lập, worker chết được nhận lại sau timeout. */
  async claim(): Promise<NotificationEvent | null> {
    const row = await this.consumer.claim();
    return row ? claimedEvent.parse(row) : null;
  }

  /** Tra chủ Listing cho event edit, không đọc profile hoặc nội dung bài đăng. */
  listing(id: string, tx: DatabaseTransaction) {
    return tx.listing.findUnique({ where: { id }, select: { id: true, ownerId: true } });
  }

  /** Chọn Conversation tồn tại trước event để service xác định recipient. */
  conversations(listingId: string, through: Date, tx: DatabaseTransaction, ids?: string[]) {
    return tx.conversation.findMany({
      where: { listingId, ...(ids ? { id: { in: ids } } : { createdAt: { lte: through } }) },
      select: { id: true, participants: { select: { userId: true } } },
    });
  }

  /** Chỉ lấy reference Message; consumer không cần nội dung tin nhắn hoặc ảnh. */
  message(id: string, tx: DatabaseTransaction) {
    return tx.message.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        senderId: true,
        conversationId: true,
        proposalId: true,
        conversation: { select: { listingId: true, participants: { select: { userId: true } } } },
      },
    });
  }

  /** Lấy actor/recipient/card từ quan hệ Proposal đã commit. */
  proposal(id: string, tx: DatabaseTransaction) {
    return tx.transactionProposal.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        proposerId: true,
        conversationId: true,
        listingId: true,
        listing: { select: { ownerId: true } },
        card: { select: { id: true } },
      },
    });
  }

  /** Khớp cùng predicate User công khai của Chat, kèm membership người nhận hiện tại. */
  async allowed(intent: NotificationIntent, tx: DatabaseTransaction): Promise<boolean> {
    if (intent.actorId === intent.recipientId) return false;
    const eligible = await tx.user.count({
      where: {
        ...visibleUserWhere(intent.recipientId),
        OR: [
          { id: intent.actorId },
          {
            id: intent.recipientId,
            conversationParticipants: { some: { conversationId: intent.conversationId } },
          },
        ],
      },
    });
    return eligible === 2;
  }

  /** Một unread MESSAGE theo constraint; event cũ không kéo lùi latest hoặc làm hồi sinh hàng đã xóa. */
  async persist(
    intent: NotificationIntent,
    event: NotificationEvent,
    tx: DatabaseTransaction,
  ): Promise<string | null> {
    if (
      intent.eventKey &&
      (await tx.notification.findFirst({
        where: { recipientId: intent.recipientId, eventKey: intent.eventKey },
        select: { id: true },
      }))
    )
      return null;
    let groupedId: string | undefined;
    if (intent.type === "MESSAGE") {
      const message = await tx.message.findUniqueOrThrow({
        where: { id: intent.messageId! },
        select: { createdAt: true, id: true },
      });
      // Hàng đã đọc/xóa cũng là watermark cho sự kiện cũ đến sau, độc lập read cursor Chat.
      const boundary = await tx.notification.findFirst({
        where: {
          recipientId: intent.recipientId,
          conversationId: intent.conversationId,
          type: "MESSAGE",
          latestMessage: {
            OR: [
              { createdAt: { gt: message.createdAt } },
              { createdAt: message.createdAt, id: { gte: message.id } },
            ],
          },
        },
        select: { id: true },
      });
      if (boundary) return null;
      const existing = await tx.notification.findFirst({
        where: {
          recipientId: intent.recipientId,
          conversationId: intent.conversationId,
          type: "MESSAGE",
          isRead: false,
          deletedAt: null,
        },
        select: { id: true },
      });
      groupedId = existing?.id;
    }
    const clock = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS now`;
    const previous = await tx.notification.aggregate({
      where: { recipientId: intent.recipientId },
      _max: { updatedAt: true },
    });
    // Recipient lock và +1 ms tạo event boundary riêng cho cả burst trong một mili giây.
    const now = new Date(
      Math.max(clock[0].now.getTime(), (previous._max.updatedAt?.getTime() ?? 0) + 1),
    );
    if (groupedId) {
      await tx.notification.update({
        where: { id: groupedId },
        data: { latestMessageId: intent.messageId, lastEventId: event.id, updatedAt: now },
        select: { id: true },
      });
      return groupedId;
    }
    const data: Prisma.NotificationUncheckedCreateInput = {
      recipientId: intent.recipientId,
      type: intent.type,
      conversationId: intent.conversationId,
      listingId: intent.listingId,
      proposalId: intent.proposalId,
      eventKey: intent.eventKey,
      latestMessageId: intent.messageId,
      lastEventId: event.id,
      createdAt: now,
      updatedAt: now,
    };
    return (await tx.notification.create({ data, select: { id: true } })).id;
  }

  /** Biên nhận và hoàn tất outbox cùng transaction Notification; fencing thất bại buộc rollback. */
  async complete(event: NotificationEvent, tx: DatabaseTransaction): Promise<void> {
    await this.consumer.complete(event, tx, "Notification lease superseded");
  }

  /** Retry bền vững không log payload, credentials hoặc exception từ database. */
  async fail(event: NotificationEvent): Promise<Date | null> {
    return this.consumer.fail(event);
  }
}
