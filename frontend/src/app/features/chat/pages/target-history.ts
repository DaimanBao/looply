import type { ChatConversation } from '../models/chat.models';
import type { ConversationState } from '../state/conversation.state';

/** Card cũ được tìm qua keyset hiện có, dừng ngay khi đổi route/identity hoặc gặp lỗi. */
export async function loadTargetHistory(input: {
  state: ConversationState;
  id: string;
  target: string;
  isCurrent: () => boolean;
  reveal: (row: ChatConversation) => void;
  setError: (message: string) => void;
}): Promise<void> {
  const { state, id, target, isCurrent, reveal, setError } = input;
  setError('');
  await state.load(id);
  if (!isCurrent()) return;
  const row = state.conversation();
  if (row) reveal(row);
  if (!target) return;

  let previousCursor: string | undefined;
  while (isCurrent()) {
    if (state.messages().some((message) => message.id === target)) return;
    const cursor = state.nextCursor();
    // Trang lỗi có thể giữ cursor cũ; dừng thay vì gọi lại cùng trang.
    if (!cursor || cursor === previousCursor || state.error()) break;
    previousCursor = cursor;
    await state.older();
  }
  if (!isCurrent()) return;
  setError('Nội dung được nhắc đến không còn khả dụng. Bạn vẫn có thể xem hội thoại.');
}
