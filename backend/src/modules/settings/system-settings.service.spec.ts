import { describe, expect, it, vi } from "vitest";
import { parseListingLimits, SystemSettingsService } from "./system-settings.service";
import { defaultListingLimits, systemSettingSeeds } from "./settings.types";
import { seedSystemSettings } from "./system-settings.seed";

describe("SystemSettingsService", () => {
  it("parses configured listing limits and falls back per invalid key", () => {
    const rows = systemSettingSeeds.map((seed) => ({
      key: seed.key,
      value:
        seed.key === "listing.max_images"
          ? "5"
          : seed.key === "listing.max_video_size_mb"
            ? "not-a-number"
            : seed.value,
      valueType: seed.valueType,
    }));
    expect(parseListingLimits(rows)).toEqual({
      ...defaultListingLimits,
      maxImages: 5,
    });
  });

  it("caches database values for the TTL and refreshes after expiry", async () => {
    let clock = 1_000;
    let calls = 0;
    const repository = {
      systemSettings: vi.fn(async () => {
        calls++;
        return systemSettingSeeds.map((seed) => ({
          key: seed.key,
          value: seed.key === "listing.max_images" ? (calls === 1 ? "4" : "6") : seed.value,
          valueType: seed.valueType,
        }));
      }),
    };
    const service = new SystemSettingsService(repository, {
      ttlMs: 60_000,
      now: () => clock,
    });
    expect((await service.listingLimits()).maxImages).toBe(4);
    expect((await service.listingLimits()).maxImages).toBe(4);
    expect(calls).toBe(1);
    clock += 60_000;
    expect((await service.listingLimits()).maxImages).toBe(6);
    expect(calls).toBe(2);
  });

  it("returns safe fallbacks when database read fails", async () => {
    const service = new SystemSettingsService({
      systemSettings: async () => {
        throw new Error("database unavailable");
      },
    });
    expect(await service.listingLimits()).toEqual(defaultListingLimits);
  });

  it("seeds five defaults without overwriting configured values", async () => {
    const upsert = vi.fn();
    await seedSystemSettings({ systemSetting: { upsert } } as never);
    expect(upsert).toHaveBeenCalledTimes(5);
    for (const call of upsert.mock.calls) {
      expect(call[0]).toMatchObject({
        where: { key: expect.any(String) },
        create: expect.objectContaining({ valueType: "number" }),
        update: { valueType: "number", description: expect.any(String) },
      });
      expect(call[0].update).not.toHaveProperty("value");
    }
  });
});
