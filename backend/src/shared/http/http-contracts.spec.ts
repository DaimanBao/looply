import { describe, expect, it } from "vitest";
import { cursorPage } from "./pagination";

describe("Explicit HTTP serialization", () => {
  // Dựng cấu trúc phân trang công khai từ DTO do module sở hữu chọn tường minh.
  it("constructs a terminal page", () => {
    expect(cursorPage([{ id: "public-id" }], null)).toEqual({
      data: [{ id: "public-id" }],
      pagination: { nextCursor: null },
    });
  });
});
