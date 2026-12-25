import sharp from "sharp";
import { AppError } from "../../shared/errors/app-error";

export type WebpRenderOutput = { width: number; height: number; timeoutSeconds?: number };
export type WebpRenderRules = { maxPixels?: number; quality?: number };

/** Giải mã ảnh thật, giới hạn giải nén, loại metadata và tạo các bản WebP theo kích thước yêu cầu. */
export async function renderWebpImages(
  input: Buffer,
  outputs: readonly WebpRenderOutput[],
  invalid: () => AppError,
  rules: WebpRenderRules = {},
): Promise<Buffer[]> {
  try {
    const image = sharp(input, {
      limitInputPixels: rules.maxPixels ?? 40_000_000,
      failOn: "warning",
      animated: true,
    });
    const metadata = await image.metadata();
    if (
      !metadata.format ||
      !["jpeg", "png", "webp"].includes(metadata.format) ||
      (metadata.pages ?? 1) > 1
    )
      throw new Error("Unsupported image");
    const base = image.rotate();
    const rendered: Buffer[] = [];
    for (const { width, height, timeoutSeconds } of outputs) {
      let pipeline = base
        .clone()
        .resize(width, height, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: rules.quality ?? 85 });
      if (timeoutSeconds !== undefined) pipeline = pipeline.timeout({ seconds: timeoutSeconds });
      rendered.push(await pipeline.toBuffer());
    }
    return rendered;
  } catch {
    throw invalid();
  }
}
