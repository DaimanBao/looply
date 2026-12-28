import {
  boolean,
  choice,
  date as decodeDate,
  integer,
  nullable,
  nullableText,
  price as decodePrice,
  record,
  text,
  uuid,
} from '../../../core/http/api.decode';
import type {
  ChatConversation,
  ChatListing,
  ChatMessage,
  ChatPage,
  ChatProposal,
  ChatSnapshot,
} from '../models/chat.models';
import { isUuid } from '../../../shared/validation/format';

const invalidResponse = 'Phản hồi Chat không hợp lệ.';
const invalidState = 'Trạng thái Chat không hợp lệ.';
const invalidId = 'Định danh Chat không hợp lệ.';
const invalidPrice = 'Giá giao dịch không hợp lệ.';
const invalidTime = 'Thời gian Chat không hợp lệ.';

/** Kiểm tra UUID trước khi ghép đường dẫn tài nguyên. */
function id(value: unknown): string {
  return uuid(text(value, invalidResponse), invalidId);
}

/** Đường dẫn media chỉ được phép về đúng API nội bộ; không nhận URL bên thứ ba. */
function mediaPath(value: unknown): string | null {
  const result = nullableText(value, invalidResponse);
  if (result === null) return null;
  const [path, query, extra] = result.split('?');
  const parts = path.split('/');
  const conversation =
    parts.length === 7 &&
    parts[4]?.toLowerCase() === 'messages' &&
    isUuid(parts[3]) &&
    isUuid(parts[5]) &&
    ['image', 'snapshot'].includes(parts[6]?.toLowerCase() ?? '') &&
    query === undefined;
  const listing =
    parts.length === 6 &&
    parts[4]?.toLowerCase() === 'media' &&
    isUuid(parts[3]) &&
    isUuid(parts[5]) &&
    query?.toLowerCase() === 'variant=thumbnail';
  const allowed =
    extra === undefined &&
    parts[0] === '' &&
    parts[1]?.toLowerCase() === 'api' &&
    ((parts[2]?.toLowerCase() === 'conversations' && conversation) ||
      (parts[2]?.toLowerCase() === 'listings' && listing));
  if (!allowed) throw new Error('Đường dẫn ảnh không hợp lệ.');
  return result;
}

/** Giá tiền được giữ dạng chuỗi để không mất độ chính xác Decimal. */
function price(value: unknown): string | null {
  if (value === null) return null;
  return decodePrice(text(value, invalidResponse), invalidPrice);
}

/** Kiểm tra timestamp tại ranh giới HTTP. */
function date(value: unknown): string {
  return decodeDate(text(value, invalidResponse), invalidTime);
}

/** Mã thuê của server không được thay đổi khi nhập giá thương lượng. */
function unit(value: unknown): 'DAY' | 'MONTH' | null {
  return nullable(value, (entry) => choice(entry, ['DAY', 'MONTH'], invalidState));
}

/** Thông tin Listing hiện tại chỉ phục vụ card ngữ cảnh, không ghi đè snapshot cũ. */
function listing(value: unknown): ChatListing | null {
  if (value === null) return null;
  const row = record(value);
  return {
    id: id(row['id']),
    ownerId: id(row['ownerId']),
    title: text(row['title'], invalidResponse),
    type: choice(row['type'], ['SALE', 'RENT', 'EXCHANGE'], invalidState),
    status: choice(row['status'], ['ACTIVE', 'HIDDEN', 'DELETED'], invalidState),
    price: price(row['price']),
    rentalUnit: unit(row['rentalUnit']),
    coverPath: mediaPath(row['coverPath']),
  };
}

/** Kiểm tra Inbox/detail có đúng hai participant và số chưa đọc không âm. */
export function decodeConversation(value: unknown): ChatConversation {
  const row = record(value);
  const participants = row['participants'];
  if (!Array.isArray(participants) || participants.length !== 2)
    throw new Error('Hội thoại không hợp lệ.');
  const unreadCount = integer(row['unreadCount'], {
    min: 0,
    max: Number.MAX_SAFE_INTEGER,
    message: 'Hội thoại không hợp lệ.',
  });
  const hidden = boolean(row['hidden'], 'Hội thoại không hợp lệ.');
  return {
    id: id(row['id']),
    type: choice(row['type'], ['DIRECT', 'LISTING'], invalidState),
    participants: participants.map((value: unknown) => {
      const p = record(value);
      return {
        userId: id(p['userId']),
        displayName: text(p['displayName'], invalidResponse),
        status: choice(
          p['status'],
          ['ACTIVE', 'PENDING_DELETION', 'DELETING', 'DELETED'],
          invalidState,
        ),
        avatarUrl: nullableText(p['avatarUrl'], invalidResponse),
      };
    }),
    listing: listing(row['listing']),
    unreadCount,
    hidden,
    createdAt: date(row['createdAt']),
    lastMessageAt: nullable(row['lastMessageAt'], date),
  };
}

/** Chỉ nhận proposal đúng enum và giá, không lấy quyền thao tác từ payload client. */
function proposal(value: unknown): ChatProposal | null {
  if (value === null) return null;
  const row = record(value);
  return {
    id: id(row['id']),
    kind: choice(
      row['kind'],
      ['LISTED_PRICE', 'NEGOTIATED_PRICE', 'EXCHANGE_CONTACT'],
      invalidState,
    ),
    status: choice(row['status'], ['PENDING', 'ACCEPTED', 'REJECTED'], invalidState),
    type: choice(row['type'], ['SALE', 'RENT', 'EXCHANGE'], invalidState),
    listedPrice: price(row['listedPrice']),
    proposedPrice: price(row['proposedPrice']),
    rentalUnit: unit(row['rentalUnit']),
  };
}

/** Snapshot thiếu/hết hạn ảnh luôn có thể hiển thị text và placeholder. */
function snapshot(value: unknown): ChatSnapshot | null {
  if (value === null) return null;
  const row = record(value);
  const imageAvailable = boolean(row['imageAvailable'], 'Snapshot không hợp lệ.');
  return {
    listingId: id(row['listingId']),
    title: text(row['title'], invalidResponse),
    type: choice(row['type'], ['SALE', 'RENT', 'EXCHANGE'], invalidState),
    listedPrice: price(row['listedPrice']),
    rentalUnit: unit(row['rentalUnit']),
    imageAvailable,
    imagePath: mediaPath(row['imagePath']),
  };
}

/** Tin nhắn chỉ hiển thị text qua Angular interpolation, không chèn HTML người dùng. */
export function decodeMessage(value: unknown): ChatMessage {
  const row = record(value);
  return {
    id: id(row['id']),
    conversationId: id(row['conversationId']),
    senderId: id(row['senderId']),
    requestId: id(row['requestId']),
    type: choice(row['type'], ['TEXT', 'TRANSACTION_CARD'], invalidState),
    content: nullableText(row['content'], invalidResponse),
    createdAt: date(row['createdAt']),
    state: choice(row['state'], ['SENT', 'DELIVERED', 'READ'], invalidState),
    imagePath: mediaPath(row['imagePath']),
    proposal: proposal(row['proposal']),
    snapshot: snapshot(row['snapshot']),
  };
}

/** Giới hạn trang như contract và giữ cursor opaque để server xác minh phạm vi. */
export function decodeChatPage<T>(value: unknown, decode: (item: unknown) => T): ChatPage<T> {
  const row = record(value);
  if (!Array.isArray(row['data']) || row['data'].length > 50)
    throw new Error('Trang Chat không hợp lệ.');
  return {
    data: row['data'].map(decode),
    pagination: {
      nextCursor: nullableText(record(row['pagination'])['nextCursor'], invalidResponse),
    },
  };
}
