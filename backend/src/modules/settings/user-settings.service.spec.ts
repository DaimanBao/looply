import { describe, expect, it, vi } from "vitest";
import type { Principal } from "../auth";
import { UserSettingsService } from "./user-settings.service";
import { userSettingsPatchSchema } from "./settings.schema";
import { defaultUserSettings } from "./settings.types";

const principal: Principal = {
  userId: "user-1",
  sessionId: "session-1",
} as Principal;
const persisted = {
  userId: principal.userId,
  theme: "dark",
  language: "en",
  notifyEmail: false,
  notifyChat: true,
  updatedAt: new Date(),
};

describe("UserSettingsService", () => {
  it("returns defaults when the user has no settings row", async () => {
    const service = new UserSettingsService(
      {
        userSettings: vi.fn().mockResolvedValue(null),
      } as never,
      { requireCurrent: vi.fn() } as never,
    );
    expect(await service.get(principal)).toEqual(defaultUserSettings);
  });

  it("upserts a validated partial update under the user lock and current session", async () => {
    const upsertUserSettings = vi.fn().mockResolvedValue(persisted);
    const requireCurrent = vi.fn().mockResolvedValue(undefined);
    const repository = {
      transaction: (run: (tx: object) => Promise<unknown>) => run({}),
      lockUser: vi.fn().mockResolvedValue(undefined),
      upsertUserSettings,
    };
    const service = new UserSettingsService(
      repository as never,
      {
        requireCurrent,
      } as never,
    );
    const patch = userSettingsPatchSchema.parse({
      theme: "dark",
      notifyEmail: false,
    });
    expect(await service.update(principal, patch)).toEqual({
      theme: "dark",
      language: "en",
      notifyEmail: false,
      notifyChat: true,
    });
    expect(repository.lockUser).toHaveBeenCalledWith({}, principal.userId);
    expect(requireCurrent).toHaveBeenCalledWith(principal, {});
    expect(upsertUserSettings).toHaveBeenCalledWith(principal.userId, patch, {});
  });

  it("validates theme, language, booleans and non-empty strict patches", () => {
    expect(userSettingsPatchSchema.safeParse({ theme: "system" }).success).toBe(true);
    expect(userSettingsPatchSchema.safeParse({ language: "en" }).success).toBe(true);
    expect(userSettingsPatchSchema.safeParse({ notifyChat: false }).success).toBe(true);
    for (const invalid of [
      {},
      { theme: "blue" },
      { language: "x" },
      { notifyEmail: "yes" },
      { unknown: true },
    ])
      expect(userSettingsPatchSchema.safeParse(invalid).success).toBe(false);
  });
});
