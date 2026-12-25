import { AppError } from "../../shared/errors/app-error";
import { renderWebpImages } from "./image-render";
import { videoSignature } from "./listing-video";

export const listingImageConfig = {
  maxInputBytes: 10 * 1024 * 1024,
  maxPixels: 40_000_000,
  detailEdge: 1600,
  thumbnailEdge: 400,
  quality: 85,
  processingSeconds: 15,
};
/** Giải mã pixel thực với giới hạn giải nén, loại metadata và tạo cả hai bản WebP bất biến. */
export async function optimizeListingImage(
  input: Buffer,
): Promise<{ detail: Buffer; thumbnail: Buffer }> {
  if (videoSignature(input))
    throw new AppError(503, "MEDIA_VIDEO_UNAVAILABLE", "Video uploads are not available yet.");
  if (input.length > listingImageConfig.maxInputBytes)
    throw new AppError(413, "PAYLOAD_TOO_LARGE", "Choose an image up to 10 MiB.");
  const [detail, thumbnail] = await renderWebpImages(
    input,
    [
      {
        width: listingImageConfig.detailEdge,
        height: listingImageConfig.detailEdge,
        timeoutSeconds: listingImageConfig.processingSeconds,
      },
      {
        width: listingImageConfig.thumbnailEdge,
        height: listingImageConfig.thumbnailEdge,
        timeoutSeconds: listingImageConfig.processingSeconds,
      },
    ],
    () => new AppError(415, "UNSUPPORTED_MEDIA", "Choose a valid JPEG, PNG or WebP image."),
    {
      maxPixels: listingImageConfig.maxPixels,
      quality: listingImageConfig.quality,
    },
  );
  return { detail, thumbnail };
}
