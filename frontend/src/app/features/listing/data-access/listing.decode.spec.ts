import { describe, expect, it } from 'vitest';
import { decodeListingDetail, decodeListingPage } from './listing.decode';
import { listingFixture } from '../testing/listing.fixture';

describe('Listing decoder with legacy media', () => {
  it('decodes more images and a longer video than current dynamic limits', () => {
    const base = listingFixture();
    const images = Array.from({ length: 5 }, (_, position) => {
      const id = `00000000-0000-4000-8000-${String(position + 10).padStart(12, '0')}`;
      return {
        ...base.cover,
        id,
        position,
        isCover: position === 4,
        deliveryPath: `/api/listings/${base.id}/media/${id}`,
      };
    });
    const videoId = '00000000-0000-4000-8000-000000000099';
    const payload = {
      ...base,
      cover: images[4],
      media: [
        ...images,
        {
          id: videoId,
          type: 'VIDEO',
          mimeType: 'video/mp4',
          sizeBytes: '100',
          durationSeconds: 180,
          position: null,
          isCover: false,
          deliveryPath: `/api/listings/${base.id}/media/${videoId}`,
        },
      ],
    };

    const detail = decodeListingDetail(payload);
    expect(detail.media).toHaveLength(6);
    expect(detail.media.filter((asset) => asset.type === 'IMAGE')).toHaveLength(5);
    expect(detail.cover.position).toBe(4);
    expect(detail.media.find((asset) => asset.type === 'VIDEO')?.durationSeconds).toBe(180);

    const page = decodeListingPage({
      data: [{ ...base, cover: images[4] }],
      pagination: { nextCursor: null },
    });
    expect(page.data[0].cover.position).toBe(4);
  });
});
