import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import type { DatabaseTransaction } from "../../shared/database/prisma";
import { xminVersion } from "../../shared/database/sql";

export class ChatSnapshotRepository {
  /** Chứa truy vấn vòng đời snapshot tách khỏi repository hội thoại/tin nhắn. */
  constructor(private readonly db: PrismaClient) {}

  /** Đặt trước snapshot có tracking nguồn trước khi copy ngoài transaction. */
  reserveSnapshot(data: Prisma.ListingCardSnapshotUncheckedCreateInput, tx: DatabaseTransaction) {
    return tx.listingCardSnapshot.create({ data });
  }

  /** Đọc snapshot mới nhất sau khi đã khóa Conversation; không tin trạng thái trước copy. */
  snapshot(id: string, tx: DatabaseTransaction) {
    return tx.listingCardSnapshot.findUnique({ where: { id } });
  }

  /** Tra metadata cho inventory key riêng; ảnh AVAILABLE không bao giờ bị xóa theo tuổi file. */
  snapshotByKey(imageStorageKey: string) {
    return this.db.listingCardSnapshot.findUnique({ where: { imageStorageKey } });
  }

  /** Token MVCC ngắn hạn ngăn worker cũ xác nhận thế hệ cleanup vừa được writer muộn mở lại. */
  async snapshotVersion(id: string, tx?: DatabaseTransaction): Promise<string | undefined> {
    return xminVersion(tx ?? this.db, "listing_card_snapshots", id);
  }

  /** Cập nhật snapshot do service chọn, giữ source ref chỉ trong thời gian staging. */
  updateSnapshot(
    id: string,
    data: Prisma.ListingCardSnapshotUncheckedUpdateInput,
    tx: DatabaseTransaction,
  ) {
    return tx.listingCardSnapshot.update({ where: { id }, data });
  }

  /** Hàng rào lease ngay tại UPDATE cuối ngăn publish trễ dù các câu SQL trước đó đã chờ lâu. */
  async publishSnapshot(
    id: string,
    messageId: string,
    size: number,
    createdAt: Date,
    tx: DatabaseTransaction,
  ): Promise<number> {
    return tx.$executeRaw`UPDATE listing_card_snapshots
      SET "messageId"=${messageId}::uuid, "snapshotCreatedAt"=${createdAt},
        "imageState"='AVAILABLE', "imageSizeBytes"=${BigInt(size)},
        "sourceMediaId"=NULL, "sourceListingVersion"=NULL
      WHERE id=${id}::uuid AND "imageState"='PREPARING'
        AND "createdAt" > clock_timestamp() - INTERVAL '15 minutes'`;
  }

  /** Nạp tập ảnh có khả năng hết hạn trong một Conversation đang khóa. */
  snapshots(conversationId: string, tx: DatabaseTransaction) {
    return tx.listingCardSnapshot.findMany({
      where: { conversationId, imageState: { in: ["AVAILABLE", "PREPARING"] } },
    });
  }

  /** Worker quét có phân trang định danh; không tải toàn bộ snapshot trong một nhịp. */
  cleanupConversations(after?: string) {
    return this.db.conversation.findMany({
      where: {
        ...(after ? { id: { gt: after } } : {}),
        cardSnapshots: { some: { imageState: { not: "DELETED" } } },
      },
      select: { id: true },
      orderBy: { id: "asc" },
      take: 20,
    });
  }

  /** Tombstone cho phép retry vật lý mà không phục hồi quyền phục vụ. */
  revokedSnapshots(after?: string) {
    return this.db.listingCardSnapshot.findMany({
      where: { imageState: "REVOKED", ...(after ? { id: { gt: after } } : {}) },
      take: 20,
      orderBy: { id: "asc" },
    });
  }

  /** Hoàn tất sự kiện cleanup sau khi vật lý và tombstone đã xong; consumer Notification không xử lý loại này. */
  completeSnapshotCleanup(conversationId: string, snapshotId: string, tx: DatabaseTransaction) {
    return tx.outboxEvent.updateMany({
      where: {
        aggregateId: conversationId,
        eventType: "chat.snapshot.revoked",
        payload: { path: ["snapshotId"], equals: snapshotId },
      },
      data: { status: "PROCESSED", processedAt: new Date() },
    });
  }
}
