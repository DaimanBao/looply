import { z } from "zod";

/** Giá tiền dương tối đa 15 chữ số, giữ dạng chuỗi để không mất chính xác. */
export const priceString = z.string().regex(/^[1-9][0-9]{0,14}$/);

/** UUID tài nguyên được chuẩn hóa chữ thường trước khi vào database hoặc URL nội bộ. */
export const resourceId = z.uuid().transform((value) => value.toLowerCase());
