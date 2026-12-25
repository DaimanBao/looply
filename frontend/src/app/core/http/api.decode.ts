import type { AccountStatus, SessionTokens } from './api.models';

const invalidResponse = 'Phản hồi máy chủ không hợp lệ.';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pricePattern = /^[1-9][0-9]{0,14}$/;

/** Kiểm tra ranh giới object JSON không tin cậy mà không ép kiểu thiếu an toàn. */
export function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error(invalidResponse);
  return Object.fromEntries(Object.entries(value));
}
/** Đọc chuỗi bắt buộc tại ranh giới JSON không tin cậy. */
export function text(value: unknown, message = invalidResponse): string {
  if (typeof value !== 'string') throw new Error(message);
  return value;
}
/** Phân biệt null hợp lệ với thiếu trường hoặc sai định dạng. */
export function nullableText(value: unknown, message = invalidResponse): string | null {
  return value === null ? null : text(value, message);
}
/** Đọc giá trị nullable bằng decoder do bên gọi chọn. */
export function nullable<T>(value: unknown, decode: (value: unknown) => T): T | null {
  return value === null ? null : decode(value);
}
/** Đọc boolean mà không ép theo truthiness. */
export function boolean(value: unknown, message = invalidResponse): boolean {
  if (typeof value !== 'boolean') throw new Error(message);
  return value;
}
/** Chỉ chấp nhận số nguyên an toàn trong khoảng contract. */
export function integer(
  value: unknown,
  {
    min,
    max = 2147483647,
    message = invalidResponse,
  }: {
    min: number;
    max?: number;
    message?: string;
  },
): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max)
    throw new Error(message);
  return value;
}
/** Kiểm tra UUID trước khi dùng trong URL nội bộ. */
export function uuid(value: unknown, message = invalidResponse): string {
  const result = text(value, message);
  if (!uuidPattern.test(result)) throw new Error(message);
  return result;
}
/** Kiểm tra timestamp tại ranh giới HTTP. */
export function date(value: unknown, message = invalidResponse): string {
  const result = text(value, message);
  if (!Number.isFinite(Date.parse(result))) throw new Error(message);
  return result;
}
/** Kiểm tra tập enum hữu hạn và giữ kiểu literal cho template. */
export function choice<const T extends string>(
  value: unknown,
  choices: readonly T[],
  message = invalidResponse,
): T {
  const result = choices.find((item) => item === value);
  if (!result) throw new Error(message);
  return result;
}
/** Giá tiền nullable được giữ dạng chuỗi để không mất độ chính xác Decimal. */
export function price(value: unknown, message = invalidResponse): string | null {
  if (value === null) return null;
  const result = text(value, message);
  if (!pricePattern.test(result)) throw new Error(message);
  return result;
}
/** Từ chối payload phiên sai định dạng trước khi cấp quyền phía client. */
export function decodeTokens(value: unknown): SessionTokens {
  const payload = record(value);
  const status = payload['status'];
  if (
    typeof payload['accessToken'] !== 'string' ||
    !payload['accessToken'] ||
    payload['expiresIn'] !== 900 ||
    !isAccountStatus(status)
  )
    throw new Error('Phản hồi phiên không hợp lệ.');
  return { accessToken: payload['accessToken'], expiresIn: 900, status };
}
/** Giới hạn giá trị vòng đời tài khoản theo contract đã duyệt. */
function isAccountStatus(value: unknown): value is AccountStatus {
  return (
    value === 'ACTIVE' ||
    value === 'PENDING_DELETION' ||
    value === 'DELETING' ||
    value === 'DELETED'
  );
}
