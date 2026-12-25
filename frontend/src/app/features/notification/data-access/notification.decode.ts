import {
  boolean,
  choice,
  date,
  nullable,
  nullableText,
  record,
  uuid,
} from '../../../core/http/api.decode';
import type { NotificationItem, NotificationPage } from '../models/notification.models';

const invalidId = 'Định danh thông báo không hợp lệ.';
const invalidTime = 'Thời gian thông báo không hợp lệ.';
const invalidItem = 'Thông báo không hợp lệ.';
const invalidPage = 'Trang thông báo không hợp lệ.';

/** Kiểm tra UUID trước khi dùng trong URL nội bộ. */
export function notificationId(value: unknown): string {
  return uuid(value, invalidId);
}

/** Projection tường minh loại preview hoặc dữ liệu ngoài contract. */
export function decodeNotification(value: unknown): NotificationItem {
  const row = record(value);
  const type = choice(row['type'], ['MESSAGE', 'TRANSACTION', 'LISTING_UPDATED'], invalidItem);
  const isRead = boolean(row['isRead'], invalidItem);
  return {
    id: notificationId(row['id']),
    type,
    isRead,
    conversationId: nullable(row['conversationId'], notificationId),
    listingId: nullable(row['listingId'], notificationId),
    proposalId: nullable(row['proposalId'], notificationId),
    latestMessageId: nullable(row['latestMessageId'], notificationId),
    lastEventId: nullable(row['lastEventId'], notificationId),
    createdAt: date(row['createdAt'], invalidTime),
    updatedAt: date(row['updatedAt'], invalidTime),
  };
}

/** Chỉ chấp nhận trang có cursor đúng kiểu và server boundary hợp lệ. */
export function decodeNotificationPage(value: unknown): NotificationPage {
  const row = record(value);
  const pagination = record(row['pagination']);
  if (!Array.isArray(row['data'])) throw new Error(invalidPage);
  return {
    data: row['data'].map(decodeNotification),
    pagination: { nextCursor: nullableText(pagination['nextCursor'], invalidPage) },
    asOf: date(row['asOf'], invalidTime),
  };
}
