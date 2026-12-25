export type CursorPage<T> = { data: T[]; pagination: { nextCursor: string | null } };

/** Bọc DTO do module sở hữu chọn tường minh trong cấu trúc phân trang công khai. */
export function cursorPage<T>(data: T[], nextCursor: string | null): CursorPage<T> {
  return { data, pagination: { nextCursor } };
}
