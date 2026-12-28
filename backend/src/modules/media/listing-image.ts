import { AppError } from "../../shared/errors/app-error";
import { defaultListingLimits, type ListingLimits } from "../settings";
import { renderWebpImages } from "./image-render";
import { videoSignature } from "./listing-video";

const listingImageConfig = {
  maxPixels: 40_000_000,
  detailEdge: 1600,
  thumbnailEdge: 400,
  quality: 85,
  processingSeconds: 15,
};
/** Giải mã pixel thực với giới hạn giải nén, loại metadata và tạo cả hai bản WebP bất biến. */
export async function optimizeListingImage(
  input: Buffer,
  limits: Pick<ListingLimits, "maxImageSizeMb"> = defaultListingLimits,
): Promise<{ detail: Buffer; thumbnail: Buffer }> {
  if (videoSignature(input))
    throw new AppError(503, "MEDIA_VIDEO_UNAVAILABLE", "Video uploads are not available yet.");
  if (input.length > limits.maxImageSizeMb * 1024 * 1024)
    throw new AppError(
      413,
      "PAYLOAD_TOO_LARGE",
      `Choose an image up to ${limits.maxImageSizeMb} MiB.`,
    );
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
