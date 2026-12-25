import {
  boolean,
  choice,
  date,
  integer,
  nullable,
  nullableText,
  price,
  record,
  text,
  uuid,
} from '../../../core/http/api.decode';
import type { Province, PublicProfile } from '../../../core/http/api.models';
import type {
  ListingDetail,
  ListingImage,
  ListingItem,
  ListingMedia,
  ListingPage,
  ListingSuggestion,
} from '../models/listing.models';

const invalidMessage = 'Phản hồi bài đăng không hợp lệ.';

/** Từ chối response sai định dạng mà không tiết lộ nội dung vào UI. */
function invalid(): never {
  throw new Error(invalidMessage);
}
/** Đọc projection Province do server quản lý. */
function province(value: unknown): Province {
  const row = record(value);
  return { code: text(row['code'], invalidMessage), name: text(row['name'], invalidMessage) };
}
/** Chỉ giữ trường chủ sở hữu công khai; khóa response riêng thừa không vào view model. */
function owner(value: unknown): PublicProfile {
  const row = record(value);
  return {
    id: uuid(row['id'], invalidMessage),
    username: nullableText(row['username'], invalidMessage),
    displayName: text(row['displayName'], invalidMessage),
    bio: nullableText(row['bio'], invalidMessage),
    province: row['province'] === null ? null : province(row['province']),
    avatarUrl: nullableText(row['avatarUrl'], invalidMessage),
    followers: integer(row['followers'], { min: 0, message: invalidMessage }),
    following: integer(row['following'], { min: 0, message: invalidMessage }),
  };
}
/** Kiểm tra media phân biệt theo loại và bảo đảm đường dẫn phân phối thuộc đúng Listing này. */
function media(value: unknown, listingId: string): ListingMedia {
  const row = record(value);
  const id = uuid(row['id'], invalidMessage);
  const deliveryPath = text(row['deliveryPath'], invalidMessage);
  if (deliveryPath !== `/api/listings/${listingId}/media/${id}`) invalid();
  const sizeBytes = text(row['sizeBytes'], invalidMessage);
  if (!/^[1-9][0-9]*$/.test(sizeBytes)) invalid();
  if (
    row['type'] === 'IMAGE' &&
    row['mimeType'] === 'image/webp' &&
    row['durationSeconds'] === null
  ) {
    return {
      id,
      deliveryPath,
      sizeBytes,
      type: 'IMAGE',
      mimeType: 'image/webp',
      durationSeconds: null,
      position: integer(row['position'], { min: 0, max: 4, message: invalidMessage }),
      isCover: boolean(row['isCover'], invalidMessage),
    };
  }
  if (
    row['type'] === 'VIDEO' &&
    (row['mimeType'] === 'video/mp4' || row['mimeType'] === 'video/webm') &&
    row['position'] === null &&
    row['isCover'] === false
  ) {
    return {
      id,
      deliveryPath,
      sizeBytes,
      type: 'VIDEO',
      mimeType: row['mimeType'],
      position: null,
      isCover: false,
      durationSeconds: integer(row['durationSeconds'], {
        min: 1,
        max: 180,
        message: invalidMessage,
      }),
    };
  }
  return invalid();
}
/** Giải mã projection chung và thực thi bất biến tiền tệ SALE/RENT/EXCHANGE. */
function item(value: unknown): ListingItem {
  const row = record(value);
  const id = uuid(row['id'], invalidMessage);
  const type = choice(row['type'], ['SALE', 'RENT', 'EXCHANGE'], invalidMessage);
  const status = choice(row['status'], ['ACTIVE', 'HIDDEN', 'DELETED'], invalidMessage);
  const priceValue = price(row['price'], invalidMessage);
  const rentalUnit = nullable(row['rentalUnit'], (value) =>
    choice(value, ['DAY', 'MONTH'], invalidMessage),
  );
  if (type === 'EXCHANGE' ? priceValue !== null : priceValue === null) invalid();
  if (type === 'RENT' ? rentalUnit === null : rentalUnit !== null) invalid();
  const cover = media(row['cover'], id);
  if (cover.type !== 'IMAGE' || !cover.isCover) invalid();
  return {
    id,
    type,
    status,
    price: priceValue,
    rentalUnit,
    title: text(row['title'], invalidMessage),
    cover,
    province: province(row['province']),
    owner: owner(row['owner']),
    isFollowed: boolean(row['isFollowed'], invalidMessage),
    createdAt: date(row['createdAt'], invalidMessage),
    updatedAt: date(row['updatedAt'], invalidMessage),
  };
}
/** Kiểm tra projection/cursor; danh sách riêng chỉ nhận ACTIVE/HIDDEN của đúng chủ. */
export function decodeListingPage(value: unknown, ownerId?: string): ListingPage {
  const row = record(value);
  if (!Array.isArray(row['data']) || row['data'].length > 48) invalid();
  const data = row['data'].map(item);
  if (
    data.some((listing) =>
      ownerId
        ? listing.owner.id !== ownerId || listing.status === 'DELETED'
        : listing.status !== 'ACTIVE',
    )
  )
    invalid();
  const nextCursor = nullableText(record(row['pagination'])['nextCursor'], invalidMessage);
  if (nextCursor !== null && !/^[A-Za-z0-9_-]{1,2048}$/.test(nextCursor)) invalid();
  return { data, pagination: { nextCursor } };
}
/** Kiểm tra manifest media chi tiết đầy đủ, giữ quyết định truy cập của server. */
export function decodeListingDetail(value: unknown): ListingDetail {
  const row = record(value);
  const listing = item(row);
  if (listing.status === 'DELETED' || !Array.isArray(row['media'])) invalid();
  const assets = row['media'].map((asset) => media(asset, listing.id));
  const images = assets.filter((asset): asset is ListingImage => asset.type === 'IMAGE');
  if (
    images.length < 1 ||
    images.length > 5 ||
    assets.length - images.length > 1 ||
    new Set(assets.map((asset) => asset.id)).size !== assets.length ||
    images.filter((image) => image.isCover).length !== 1 ||
    !images.some((image) => image.id === listing.cover.id && image.isCover)
  )
    invalid();
  const contactPhone = nullableText(row['contactPhone'], invalidMessage);
  if (contactPhone !== null && !/^\+[1-9][0-9]{7,14}$/.test(contactPhone)) invalid();
  return {
    ...listing,
    description: text(row['description'], invalidMessage),
    contactPhone,
    media: assets,
    version: integer(row['version'], { min: 1, message: invalidMessage }),
    activeCycle: integer(row['activeCycle'], { min: 1, message: invalidMessage }),
    hasConversations: boolean(row['hasConversations'], invalidMessage),
    hasAcceptedProposal: boolean(row['hasAcceptedProposal'], invalidMessage),
  };
}
/** Chỉ đọc gợi ý tiêu đề từ server, không triển khai tìm khớp local. */
export function decodeSuggestions(value: unknown): ListingSuggestion[] {
  const rows = record(value)['data'];
  if (!Array.isArray(rows) || rows.length > 8) invalid();
  return rows.map((value) => {
    const row = record(value);
    return {
      id: uuid(row['id'], invalidMessage),
      title: text(row['title'], invalidMessage),
    };
  });
}
