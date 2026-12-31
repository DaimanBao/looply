import { describe, expect, it, vi } from "vitest";
import type { Principal } from "../auth";
import { AdminSystemSettingsService } from "./admin-system-settings.service";
import { defaultListingLimits, systemSettingSeeds } from "./settings.types";

const admin = { userId: "admin-1", sessionId: "session-1", role: "ADMIN" } as Principal;
const user = { userId: "user-1", sessionId: "session-2", role: "USER" } as Principal;

function rows(maxImages = 3) {
  return systemSettingSeeds.map((seed) => ({
    key: seed.key,
    value: seed.key === "listing.max_images" ? String(maxImages) : seed.value,
    valueType: seed.valueType,
    description: seed.description,
    updatedAt: new Date("2026-12-31T00:00:00Z"),
  }));
}

describe("AdminSystemSettingsService", () => {
  it("rejects non-admin callers before reading or writing settings", async () => {
    const repository = {
      systemSettings: vi.fn(),
      transaction: vi.fn(),
    };
    const service = new AdminSystemSettingsService(
      repository as never,
      { requireCurrent: vi.fn() } as never,
      { clearCache: vi.fn() } as never,
    );
    await expect(service.get(user)).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(service.update(user, defaultListingLimits)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    expect(repository.systemSettings).not.toHaveBeenCalled();
    expect(repository.transaction).not.toHaveBeenCalled();
  });

  it("returns settings metadata, parsed limits and defaults for admins", async () => {
    const service = new AdminSystemSettingsService(
      { systemSettings: vi.fn().mockResolvedValue(rows(5)) } as never,
      { requireCurrent: vi.fn() } as never,
      { clearCache: vi.fn() } as never,
    );
    await expect(service.get(admin)).resolves.toMatchObject({
      limits: { ...defaultListingLimits, maxImages: 5 },
      defaults: defaultListingLimits,
      settings: expect.arrayContaining([
        expect.objectContaining({
          key: "listing.max_images",
          value: "5",
          valueType: "number",
          description: expect.any(String),
        }),
      ]),
    });
  });

  it("locks settings, rechecks the current admin role, persists all limits and clears cache", async () => {
    const saveSystemSetting = vi.fn().mockResolvedValue(undefined);
    const lockSystemSettings = vi.fn().mockResolvedValue(undefined);
    const requireCurrent = vi.fn().mockResolvedValue({ role: "ADMIN" });
    const clearCache = vi.fn();
    const repository = {
      transaction: (run: (tx: object) => Promise<unknown>) => run({}),
      lockSystemSettings,
      saveSystemSetting,
      systemSettings: vi.fn().mockResolvedValue(rows(4)),
    };
    const service = new AdminSystemSettingsService(
      repository as never,
      { requireCurrent } as never,
      { clearCache } as never,
    );
    const update = { ...defaultListingLimits, maxImages: 4 };
    await expect(service.update(admin, update)).resolves.toMatchObject({
      limits: { ...defaultListingLimits, maxImages: 4 },
    });
    expect(lockSystemSettings).toHaveBeenCalledWith({}, admin.userId);
    expect(requireCurrent).toHaveBeenCalledWith(admin, {});
    expect(saveSystemSetting).toHaveBeenCalledTimes(5);
    expect(saveSystemSetting).toHaveBeenCalledWith(
      expect.objectContaining({ key: "listing.max_images", value: "4" }),
      {},
    );
    expect(clearCache).toHaveBeenCalledOnce();
  });

  it("rejects the write when the admin role was revoked inside the transaction", async () => {
    const saveSystemSetting = vi.fn();
    const clearCache = vi.fn();
    const service = new AdminSystemSettingsService(
      {
        transaction: (run: (tx: object) => Promise<unknown>) => run({}),
        lockSystemSettings: vi.fn().mockResolvedValue(undefined),
        saveSystemSetting,
      } as never,
      { requireCurrent: vi.fn().mockResolvedValue({ role: "USER" }) } as never,
      { clearCache } as never,
    );
    await expect(service.update(admin, defaultListingLimits)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    expect(saveSystemSetting).not.toHaveBeenCalled();
    expect(clearCache).not.toHaveBeenCalled();
  });
});
