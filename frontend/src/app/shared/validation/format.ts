export const PRICE_PATTERN = /^[1-9][0-9]{0,14}$/;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Kiểm tra UUID trước khi dùng trong URL nội bộ hoặc giữ route hiện hành. */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}
