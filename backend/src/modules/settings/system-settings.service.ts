import type { SettingValueType } from "../../generated/prisma/client";
import {
  defaultListingLimits,
  listingLimitBounds,
  systemSettingSeeds,
  type ListingLimits,
} from "./settings.types";

type SettingRow = { key: string; value: string; valueType: SettingValueType };
type SystemSettingsRepository = {
  systemSettings(): PromiseLike<readonly SettingRow[]>;
};

/** Parse từng khóa độc lập; cấu hình sai hoặc thiếu chỉ fallback đúng khóa đó. */
export function parseListingLimits(rows: readonly SettingRow[]): ListingLimits {
  const limits = { ...defaultListingLimits };
  for (const seed of systemSettingSeeds) {
    const row = rows.find((item) => item.key === seed.key);
    if (!row || row.valueType !== "number") continue;
    const value = Number(row.value);
    const bounds = listingLimitBounds[seed.limit];
    if (Number.isInteger(value) && value >= bounds.min && value <= bounds.max)
      limits[seed.limit] = value;
  }
  return limits;
}

export class SystemSettingsService {
  private cache?: { expiresAt: number; limits: ListingLimits };

  /** TTL 60 giây tránh đọc database trên mỗi upload nhưng vẫn phản ánh thay đổi cấu hình. */
  constructor(
    private readonly repository: SystemSettingsRepository,
    private readonly options: { ttlMs?: number; now?: () => number } = {},
  ) {}

  async listingLimits(): Promise<ListingLimits> {
    const now = this.options.now?.() ?? Date.now();
    if (this.cache && now < this.cache.expiresAt) return { ...this.cache.limits };
    let limits: ListingLimits;
    try {
      limits = parseListingLimits(await this.repository.systemSettings());
    } catch {
      limits = { ...defaultListingLimits };
    }
    this.cache = {
      limits,
      expiresAt: now + (this.options.ttlMs ?? 60_000),
    };
    return { ...limits };
  }

  /** Xóa cache tường minh khi cấu hình thay đổi trong cùng tiến trình. */
  clearCache(): void {
    this.cache = undefined;
  }
}
