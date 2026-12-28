import { Prisma, type PrismaClient } from "../../generated/prisma/client";
import type { DatabaseTransaction } from "../../shared/database/prisma";
import { lockResources } from "../../shared/database/locks";
import { dbNow } from "../../shared/database/sql";
import { visibleUserWhere } from "../user";

const conversationProjection = {
  participants: {
    include: {
      user: { select: { id: true, displayName: true, status: true, avatarMediaId: true } },
      lastReadMessage: true,
      lastDeliveredMessage: true,
    },
  },
  listing: {
    select: {
      id: true,
      ownerId: true,
      title: true,
      type: true,
      status: true,
      price: true,
      rentalUnit: true,
      version: true,
      activeCycle: true,
      media: {
        where: { isCover: true, status: "ATTACHED", deletedAt: null },
        select: { id: true },
      },
    },
  },
} satisfies Prisma.ConversationInclude;
const messageProjection = {
  proposal: true,
  cardSnapshot: true,
} satisfies Prisma.MessageInclude;
export type ConversationRow = Prisma.ConversationGetPayload<{
  include: typeof conversationProjection;
}>;
export type MessageRow = Prisma.MessageGetPayload<{ include: typeof messageProjection }>;

export class ChatRepository {
  /** Tập trung truy vấn Chat và giao thức khóa; không quyết định nghiệp vụ trong repository. */
  constructor(private readonly db: PrismaClient) {}

  /** Giới hạn transaction có kiểm tra storage; không dùng transaction bao trùm copy snapshot. */
  transaction<T>(run: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return this.db.$transaction(run, { timeout: 120_000 });
  }

  /** Khóa từng tầng theo thứ tự được chia sẻ với Auth/User/Listing/Media. */
  async locks(
    tx: DatabaseTransaction,
    userIds: string[],
    listingId?: string | null,
    conversationId?: string,
  ) {
    await lockResources(
      tx,
      userIds.map((id) => `user:${id}`),
    );
    if (listingId) await lockResources(tx, [`listing:${listingId}`]);
    if (conversationId) await lockResources(tx, [`conversation:${conversationId}`]);
  }

  /** Đọc thời gian thực sau chờ khóa; clock PostgreSQL không cố định ở đầu transaction. */
  async now(tx: DatabaseTransaction): Promise<Date> {
    return dbNow(tx);
  }

  /** Chỉ chọn ID cần để lập tập khóa sơ bộ hoặc tìm đích realtime, không cấp quyền. */
  conversationScope(id: string) {
    return this.db.conversation.findUnique({
      where: { id },
      select: { listingId: true, participants: { select: { userId: true } } },
    });
  }

  /** Nạp dữ liệu hội thoại đầy đủ sau khi caller đã lấy khóa. */
  conversation(id: string, tx: DatabaseTransaction) {
    return tx.conversation.findUnique({
      where: { id },
      include: conversationProjection,
    });
  }

  /** Tra Listing và cover làm dữ liệu đầu vào, không cấp quyền từ kết quả sơ bộ. */
  listing(id: string, tx?: DatabaseTransaction) {
    return (tx ?? this.db).listing.findUnique({
      where: { id },
      include: { media: { where: { isCover: true, status: "ATTACHED", deletedAt: null } } },
    });
  }

  /** Đọc trạng thái participant mới nhất dưới khóa User. */
  users(ids: string[], tx: DatabaseTransaction) {
    return tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, status: true } });
  }

  /** Dùng predicate công khai của User cho trạng thái/Block; không sao chép quy tắc hai chiều. */
  async pairAllowed(ids: string[], tx: DatabaseTransaction): Promise<boolean> {
    return (
      ids.length === 2 &&
      (await tx.user.count({ where: { id: ids[1], ...visibleUserWhere(ids[0]) } })) === 1
    );
  }

  /** Tìm uniqueness thực thi đã được database bảo vệ. */
  existing(where: Prisma.ConversationWhereInput, tx: DatabaseTransaction) {
    return tx.conversation.findFirst({ where, include: conversationProjection });
  }

  /** Tạo cả hai participant trong cùng transaction, không để Conversation nửa chừng. */
  create(data: Prisma.ConversationUncheckedCreateInput, ids: string[], tx: DatabaseTransaction) {
    return tx.conversation.create({
      data: { ...data, participants: { create: ids.map((userId) => ({ userId })) } },
      include: conversationProjection,
    });
  }

  /** Inbox dùng thứ tự tạo cố định để keyset không bỏ sót do lastMessageAt thay đổi giữa trang. */
  inbox(
    userId: string,
    filter: { type?: "DIRECT" | "LISTING"; listingId?: string },
    limit: number,
    last: { id: string; createdAt: Date } | undefined,
    tx: DatabaseTransaction,
  ) {
    return tx.conversation.findMany({
      where: {
        ...filter,
        participants: { some: { userId, hiddenAt: null } },
        ...(last
          ? {
              OR: [
                { createdAt: { lt: last.createdAt } },
                { createdAt: last.createdAt, id: { lt: last.id } },
              ],
            }
          : {}),
      },
      include: conversationProjection,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
  }

  /** Nạp từng message kèm proposal và snapshot để ánh xạ DTO mà không lộ storage key. */
  message(id: string, tx: DatabaseTransaction) {
    return tx.message.findUnique({ where: { id }, include: messageProjection });
  }

  /** Retry luôn tìm theo ba khóa server đã xác thực, không chỉ requestId do client cung cấp. */
  replay(conversationId: string, senderId: string, requestId: string, tx: DatabaseTransaction) {
    return tx.message.findUnique({
      where: { conversationId_senderId_requestId: { conversationId, senderId, requestId } },
      include: messageProjection,
    });
  }

  /** Lịch sử keyset mới nhất trước, dùng timestamp cùng UUID để tránh mất tin trùng thời gian. */
  messages(
    conversationId: string,
    limit: number,
    last: { id: string; createdAt: Date } | undefined,
    tx: DatabaseTransaction,
  ) {
    return tx.message.findMany({
      where: {
        conversationId,
        ...(last
          ? {
              OR: [
                { createdAt: { lt: last.createdAt } },
                { createdAt: last.createdAt, id: { lt: last.id } },
              ],
            }
          : {}),
      },
      include: messageProjection,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
  }

  /** Ghi Message với timestamp do server đã chọn sau khóa. */
  insertMessage(data: Prisma.MessageUncheckedCreateInput, tx: DatabaseTransaction) {
    return tx.message.create({ data, include: messageProjection });
  }

  /** Chỉ ẩn phía caller, không thay đổi activity hoặc read cursor. */
  hide(conversationId: string, userId: string, now: Date, tx: DatabaseTransaction) {
    return tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { hiddenAt: now },
    });
  }

  /** Ẩn mọi hội thoại đang hiển thị của caller, giữ nguyên lịch sử và phía đối phương. */
  hideAll(userId: string, now: Date, tx: DatabaseTransaction) {
    return tx.conversationParticipant.updateMany({
      where: { userId, hiddenAt: null },
      data: { hiddenAt: now },
    });
  }

  /** Mở lại Inbox của cả hai bên khi một nội dung mới thực sự commit. */
  restore(conversationId: string, tx: DatabaseTransaction) {
    return tx.conversationParticipant.updateMany({
      where: { conversationId },
      data: { hiddenAt: null },
    });
  }

  /** Read/delivered được service kiểm tra đơn điệu trước khi ghi dưới Conversation lock. */
  receipt(
    conversationId: string,
    userId: string,
    data: { lastReadMessageId?: string; lastDeliveredMessageId?: string },
    tx: DatabaseTransaction,
  ) {
    return tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data,
    });
  }

  /** Đếm tin từ đối tác sau read cursor, không tính tin bản thân gửi. */
  async unreadCounts(rows: ConversationRow[], userId: string, tx: DatabaseTransaction) {
    if (!rows.length) return new Map<string, number>();
    const boundaries = rows.map((row) => {
      const last = row.participants.find(
        (participant) => participant.userId === userId,
      )?.lastReadMessage;
      return Prisma.sql`(${row.id}::uuid, ${last?.createdAt ?? null}::timestamptz,
        ${last?.id ?? null}::uuid)`;
    });
    // Mỗi Conversation giữ cursor riêng, kể cả khi nhiều Message cùng timestamp.
    const counts = await tx.$queryRaw<Array<{ id: string; unread: bigint }>>`
      SELECT page.id, count(*) AS unread
      FROM (VALUES ${Prisma.join(boundaries)}) AS page(id, "readAt", "readId")
      JOIN messages m ON m."conversationId" = page.id
        AND m."senderId" <> ${userId}::uuid
        AND (page."readId" IS NULL OR (m."createdAt", m.id) > (page."readAt", page."readId"))
      GROUP BY page.id`;
    return new Map(counts.map(({ id, unread }) => [id, Number(unread)]));
  }

  /** Activity chỉ đổi khi có Message mới hoặc proposal chuyển trạng thái. */
  activity(id: string, now: Date, message: boolean, tx: DatabaseTransaction) {
    return tx.conversation.update({
      where: { id },
      data: { lastActivityAt: now, ...(message ? { lastMessageAt: now } : {}) },
    });
  }

  /** Ghi outbox cùng transaction; consumer Notification xử lý độc lập, không chứa preview. */
  event(
    conversationId: string,
    eventType: string,
    payload: Prisma.InputJsonObject,
    tx: DatabaseTransaction,
  ) {
    return tx.outboxEvent.create({
      data: { aggregateType: "Conversation", aggregateId: conversationId, eventType, payload },
    });
  }

  /** Trả slot pending dưới cùng Conversation lock với mọi bên tạo/xử lý. */
  pending(conversationId: string, tx: DatabaseTransaction) {
    return tx.transactionProposal.findFirst({ where: { conversationId, status: "PENDING" } });
  }

  /** Tạo proposal chỉ từ scalar đã được application service kiểm tra. */
  proposal(data: Prisma.TransactionProposalUncheckedCreateInput, tx: DatabaseTransaction) {
    return tx.transactionProposal.create({ data });
  }

  /** Nạp card và kết quả hiện hành để kiểm tra quyền và idempotent resolve. */
  proposalCard(proposalId: string, tx: DatabaseTransaction) {
    return tx.message.findUnique({ where: { proposalId }, include: messageProjection });
  }

  /** Ghi kết quả proposal và acceptedCycle trong cùng transaction với Listing. */
  resolveProposal(
    id: string,
    data: Prisma.TransactionProposalUpdateInput,
    tx: DatabaseTransaction,
  ) {
    return tx.transactionProposal.update({ where: { id }, data });
  }
}
