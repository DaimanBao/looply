import { AppError } from "../../shared/errors/app-error";
import { renderWebpImages } from "./image-render";

/** Giải mã nội dung ảnh thực, giới hạn giải nén, loại metadata và tạo avatar tối ưu. */
export async function optimizeAvatar(input: Buffer): Promise<Buffer> {
  if (!Buffer.isBuffer(input) || input.length === 0 || input.length > 10 * 1024 * 1024)
    throw new AppError(400, "INVALID_AVATAR", "Choose an image up to 10 MiB.");
  const [avatar] = await renderWebpImages(
    input,
    [{ width: 512, height: 512 }],
    () => new AppError(400, "INVALID_AVATAR", "Choose a valid JPEG, PNG or WebP image."),
  );
  return avatar;
}
