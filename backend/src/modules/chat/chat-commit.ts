import type { DatabaseTransaction } from "../../shared/database/prisma";
import { messageDto } from "./chat.dto";
import type { ChatRetention } from "./chat-retention.service";
import type { ChatRepository, ConversationRow, MessageRow } from "./chat.repository";

/** Ghi message mới theo cùng thứ tự retention, activity, restore, outbox và DTO cho TEXT lẫn card. */
export async function commitNewMessage(
  input: {
    repository: ChatRepository;
    retention: ChatRetention;
    row: ConversationRow;
    tx: DatabaseTransaction;
    now: Date;
    recipientId: string;
    suppressNotification?: () => boolean | Promise<boolean>;
  },
  create: () => Promise<MessageRow>,
  afterCreate?: (message: MessageRow) => Promise<MessageRow>,
) {
  const { repository, retention, row, tx, now, recipientId, suppressNotification } = input;
  await retention.retire(row, now, tx);
  const inserted = await create();
  const message = afterCreate ? await afterCreate(inserted) : inserted;
  await repository.activity(
    row.id,
    new Date(Math.max(now.getTime(), row.lastActivityAt.getTime())),
    true,
    tx,
  );
  await repository.restore(row.id, tx);
  const suppressed = suppressNotification ? await suppressNotification() : undefined;
  await repository.event(
    row.id,
    "chat.message.created",
    {
      conversationId: row.id,
      messageId: message.id,
      senderId: message.senderId,
      recipientId,
      ...(suppressed === undefined ? {} : { suppressNotification: suppressed }),
    },
    tx,
  );
  return messageDto(message, { ...row, lastActivityAt: now }, now);
}
