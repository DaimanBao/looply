import { createHash } from "node:crypto";
import { AppError } from "../../shared/errors/app-error";
import { decodeCursorPayload, encodeCursorPayload } from "../../shared/http/cursor-codec";

/** Giữ thứ tự trường JSON do từng scope quy định để tương thích với cursor đã cấp. */
export function hashCursorQuery(semantics: object): string {
  return createHash("sha256").update(JSON.stringify(semantics)).digest("hex");
}

/** Chỉ nhận Base64URL chuẩn; schema của scope kiểm tra payload chưa tin cậy. */
export function readCursorPayload(after: string): unknown {
  return decodeCursorPayload(after, true);
}

/** Giữ định dạng token chung cho các trang Listing. */
export function writeCursorPayload(payload: object): string {
  return encodeCursorPayload(payload);
}

/** Dùng cùng lỗi công khai cho sai định dạng và sai ràng buộc. */
export function invalidListingCursor(): AppError {
  return new AppError(400, "VALIDATION_ERROR", "Invalid continuation cursor.", [
    { path: "query.after", code: "custom" },
  ]);
}
