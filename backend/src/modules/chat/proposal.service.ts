import { randomUUID } from "node:crypto";
import type { Principal } from "../auth";
import type { ChatMediaService } from "../media";
import { acceptListingTransaction } from "../listing";
import { lockResources } from "../../shared/database/locks";
import { AppError } from "../../shared/errors/app-error";
import type { ChatAccess } from "./chat-access";
import type { ChatEvents } from "./chat-events";
import type { ChatRetention } from "./chat-retention.service";
import type { ProposalInput } from "./chat.schema";
import { payloadHash, snapshotExpiry } from "./chat-policy";
import { messageDto } from "./chat.dto";
import type { ChatRepository } from "./chat.repository";
import type { ChatSnapshotRepository } from "./chat-snapshot.repository";
import { commitNewMessage } from "./chat-commit";

type ProposalSnapshot = Awaited<ReturnType<ChatSnapshotRepository["reserveSnapshot"]>>;
type ProposalSource = { id: string; storageKey: string };
type ProposalPreparation =
  | { kind: "replay"; message: ReturnType<typeof messageDto> }
  | { kind: "prepared"; snapshot: ProposalSnapshot; source: ProposalSource };

export class ProposalService {
  /** Điều phối card, snapshot và Listing dưới cùng thứ tự khóa, copy storage ngoài transaction. */
  constructor(
    private readonly access: ChatAccess,
    private readonly snapshots: ChatSnapshotRepository,
    private readonly media: ChatMediaService,
    private readonly retention: ChatRetention,
    private readonly events: ChatEvents,
  ) {}

  /** Chuẩn bị ảnh riêng trước khi tạo proposal; retry không tạo card hoặc ảnh lịch sử thứ hai. */
  async create(principal: Principal, id: string, input: ProposalInput) {
    const hash = payloadHash(["TRANSACTION_CARD", input.kind, input.proposedPrice ?? null]);
    const preparation = await this.prepare(principal, id, input, hash);
    if (preparation.kind === "replay") return preparation.message;
    const { snapshot, source } = preparation;
    try {
      const size = await this.copy(snapshot, source);
      const result = await this.publish(principal, id, input, hash, snapshot, source, size);
      if (result.created) await this.events.changed(id);
      return result.message;
    } catch (error) {
      await this.discard(snapshot.id, id);
      throw error instanceof AppError
        ? error
        : new AppError(503, "MEDIA_UNAVAILABLE", "Could not prepare listing card.");
    }
  }

  /** Đặt trước snapshot và xác minh Listing/cover dưới khóa trước khi copy storage. */
  private prepare(
    principal: Principal,
    id: string,
    input: ProposalInput,
    hash: string,
  ): Promise<ProposalPreparation> {
    const repository = this.access.repository;
    return this.access.withConversation(principal, id, async (row, tx) => {
      const old = await repository.replay(id, principal.userId, input.requestId, tx);
      if (old) {
        if (old.payloadHash !== hash)
          throw new AppError(409, "REQUEST_CONFLICT", "Use a new requestId.");
        return { kind: "replay" as const, message: messageDto(old, row, await repository.now(tx)) };
      }
      await this.access.writable(row, tx);
      const listing = row.listingId ? await repository.listing(row.listingId, tx) : null;
      if (
        !listing ||
        listing.ownerId === principal.userId ||
        row.contactUserId !== principal.userId
      )
        throw new AppError(403, "PROPOSAL_NOT_ALLOWED", "Only the listing contact can propose.");
      if (listing.status !== "ACTIVE")
        throw new AppError(409, "LISTING_NOT_ACTIVE", "Listing is not active.");
      if (await repository.pending(id, tx))
        throw new AppError(409, "PROPOSAL_PENDING", "Resolve the pending proposal first.");
      if ((listing.type === "EXCHANGE") !== (input.kind === "EXCHANGE_CONTACT"))
        throw new AppError(
          400,
          "INVALID_PROPOSAL_KIND",
          "Choose a proposal matching the listing type.",
        );
      const source = listing.media[0];
      if (!source || source.type !== "IMAGE")
        throw new AppError(409, "COVER_UNAVAILABLE", "Listing cover is unavailable.");
      await lockResources(tx, [`media:${source.id}`]);
      const now = await repository.now(tx);
      const snapshotId = randomUUID();
      const snapshot = await this.snapshots.reserveSnapshot(
        {
          id: snapshotId,
          conversationId: id,
          listingId: listing.id,
          title: listing.title,
          type: listing.type,
          listedPrice: listing.price,
          rentalUnit: listing.rentalUnit,
          sourceMediaId: source.id,
          sourceListingVersion: listing.version,
          imageStorageKey: `chat-snapshot/${snapshotId}.webp`,
          createdAt: now,
        },
        tx,
      );
      return {
        kind: "prepared" as const,
        snapshot,
        source: { id: source.id, storageKey: source.storageKey },
      };
    });
  }

  /** Sao chép cover sang key snapshot riêng ngoài transaction database. */
  private copy(snapshot: ProposalSnapshot, source: ProposalSource): Promise<number> {
    return this.media.copySnapshot(source, snapshot.id);
  }

  /** Hoàn tất proposal/message/snapshot và phát outbox trong một transaction. */
  private publish(
    principal: Principal,
    id: string,
    input: ProposalInput,
    hash: string,
    snapshot: ProposalSnapshot,
    source: ProposalSource,
    size: number,
  ) {
    const repository = this.access.repository;
    return this.access.withConversation(principal, id, async (row, tx) => {
      const old = await repository.replay(id, principal.userId, input.requestId, tx);
      if (old) {
        if (old.payloadHash !== hash)
          throw new AppError(409, "REQUEST_CONFLICT", "Use a new requestId.");
        await this.retention.revoke(snapshot.id, id, await repository.now(tx), tx);
        return { message: messageDto(old, row, await repository.now(tx)), created: false };
      }
      await this.access.writable(row, tx);
      const listing = row.listingId ? await repository.listing(row.listingId, tx) : null;
      await lockResources(tx, [`media:${source.id}`]);
      const current = await this.snapshots.snapshot(snapshot.id, tx);
      let now = await repository.now(tx);
      if (
        !current ||
        current.imageState !== "PREPARING" ||
        current.createdAt.getTime() + 900_000 <= now.getTime() ||
        !listing ||
        listing.status !== "ACTIVE" ||
        listing.version !== current.sourceListingVersion ||
        listing.media[0]?.id !== current.sourceMediaId
      )
        throw new AppError(
          409,
          "SNAPSHOT_CHANGED",
          "Listing or upload changed; retry the proposal.",
        );
      if (await repository.pending(id, tx))
        throw new AppError(409, "PROPOSAL_PENDING", "Resolve the pending proposal first.");
      now = await repository.now(tx);
      if (current.createdAt.getTime() + 900_000 <= now.getTime())
        throw new AppError(409, "SNAPSHOT_CHANGED", "Snapshot preparation expired; retry.");
      const message = await commitNewMessage(
        {
          repository,
          retention: this.retention,
          row,
          tx,
          now,
          recipientId: listing.ownerId,
        },
        async () => {
          const proposal = await repository.proposal(
            {
              conversationId: id,
              listingId: listing.id,
              proposerId: principal.userId,
              type: listing.type,
              proposalKind: input.kind,
              listedPriceSnapshot: listing.price,
              proposedPrice:
                input.kind === "EXCHANGE_CONTACT" ? null : (input.proposedPrice ?? listing.price),
              rentalUnit: listing.rentalUnit,
              createdCycle: listing.activeCycle,
              createdAt: now,
            },
            tx,
          );
          return repository.insertMessage(
            {
              conversationId: id,
              senderId: principal.userId,
              requestId: input.requestId,
              type: "TRANSACTION_CARD",
              proposalId: proposal.id,
              payloadHash: hash,
              createdAt: now,
            },
            tx,
          );
        },
        async (inserted) => {
          if ((await this.snapshots.publishSnapshot(snapshot.id, inserted.id, size, now, tx)) !== 1)
            throw new AppError(409, "SNAPSHOT_CHANGED", "Snapshot preparation expired; retry.");
          const published = await repository.message(inserted.id, tx);
          if (!published) throw new Error("Missing published message");
          return published;
        },
      );
      return { message, created: true };
    });
  }

  /** Thu hồi snapshot chưa publish khi copy/publish lỗi dưới khóa Conversation. */
  private discard(snapshotId: string, id: string): Promise<void> {
    const repository = this.access.repository;
    return repository.transaction(async (tx) => {
      await lockResources(tx, [`conversation:${id}`]);
      const current = await this.snapshots.snapshot(snapshotId, tx);
      if (current && current.imageState !== "AVAILABLE") {
        await this.retention.revoke(snapshotId, id, await repository.now(tx), tx);
      }
    });
  }

  /** Chủ Listing xử lý card một lần; unique acceptedCycle và Listing lock ngăn accept xung đột. */
  async resolve(
    principal: Principal,
    id: string,
    proposalId: string,
    status: "ACCEPTED" | "REJECTED",
  ) {
    const result = await this.access.withConversation(principal, id, async (row, tx) => {
      const repository = this.access.repository;
      const card = await repository.proposalCard(proposalId, tx);
      if (!card || card.conversationId !== id || !card.proposal)
        throw new AppError(404, "NOT_FOUND", "Proposal not found.");
      const listing = row.listing;
      if (!listing || listing.ownerId !== principal.userId)
        throw new AppError(
          403,
          "PROPOSAL_NOT_ALLOWED",
          "Only the listing owner can resolve proposals.",
        );
      if (card.proposal.status !== "PENDING") {
        if (card.proposal.status !== status)
          throw new AppError(409, "PROPOSAL_RESOLVED", "Proposal has already been resolved.");
        return { message: messageDto(card, row, await repository.now(tx)), changed: false };
      }
      await this.access.writable(row, tx);
      if (listing.status !== "ACTIVE")
        throw new AppError(409, "LISTING_NOT_ACTIVE", "Listing is not active.");
      if (status === "REJECTED" && card.proposal.proposalKind !== "NEGOTIATED_PRICE")
        throw new AppError(
          403,
          "PROPOSAL_NOT_REJECTABLE",
          "Only negotiated proposals can be rejected.",
        );
      const now = await repository.now(tx);
      await this.retention.retire(row, now, tx);
      await repository.resolveProposal(
        proposalId,
        {
          status,
          resolvedAt: now,
          acceptedCycle: status === "ACCEPTED" ? listing.activeCycle : null,
        },
        tx,
      );
      if (status === "ACCEPTED") await acceptListingTransaction(listing.id, principal.userId, tx);
      await repository.activity(
        id,
        new Date(Math.max(now.getTime(), row.lastActivityAt.getTime())),
        false,
        tx,
      );
      await repository.event(
        id,
        "chat.proposal.resolved",
        { conversationId: id, proposalId, status },
        tx,
      );
      return {
        message: messageDto(
          (await repository.proposalCard(proposalId, tx))!,
          { ...row, lastActivityAt: now },
          now,
        ),
        changed: true,
      };
    });
    if (result.changed) await this.events.changed(id);
    return result.message;
  }

  /** Membership/expiry kiểm tra trước và sau storage read để không phát bytes qua biên retention. */
  image(principal: Principal, id: string, messageId: string) {
    return this.access.withConversation(principal, id, async (row, tx) => {
      const repository = this.access.repository;
      const message = await repository.message(messageId, tx);
      const snapshot = message?.cardSnapshot;
      if (
        !message ||
        message.conversationId !== id ||
        !snapshot ||
        !snapshot.snapshotCreatedAt ||
        snapshot.imageState !== "AVAILABLE" ||
        (await repository.now(tx)) >= snapshotExpiry(snapshot.snapshotCreatedAt, row.lastActivityAt)
      )
        throw new AppError(404, "NOT_FOUND", "Snapshot image not found.");
      const bytes = await this.media.readSnapshot(snapshot.id);
      await this.access.sessions.requireCurrent(principal, tx);
      if (
        (await repository.now(tx)) >= snapshotExpiry(snapshot.snapshotCreatedAt, row.lastActivityAt)
      )
        throw new AppError(404, "NOT_FOUND", "Snapshot image not found.");
      return bytes;
    });
  }
}
