/** Mã hóa payload cursor dạng JSON Base64URL; thứ tự trường do bên gọi quyết định. */
export function encodeCursorPayload(payload: object): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

/** Giải mã payload cursor JSON; bật canonical để từ chối Base64URL không chuẩn. */
export function decodeCursorPayload(value: string, canonical = false): unknown {
  const bytes = Buffer.from(value, "base64url");
  if (canonical && bytes.toString("base64url") !== value) throw new Error("Invalid encoding");
  return JSON.parse(bytes.toString("utf8"));
}
