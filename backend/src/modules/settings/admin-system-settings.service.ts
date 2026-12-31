import type { SettingValueType } from "../../generated/prisma/client";
import { forbidden, type Principal, type SessionService } from "../auth";
import type { SettingsRepository } from "./settings.repository";
import type { ListingLimitsInput } from "./settings.schema";
import { defaultListingLimits, systemSettingSeeds, type ListingLimits } from "./settings.types";
import { parseListingLimits, type SystemSettingsService } from "./system-settings.service";

export type AdminSettingRow = {
  key: string;
  value: string;
  valueType: SettingValueType;
  description: string;
  updatedAt: Date;
};

export type AdminSystemSettings = {
  settings: AdminSettingRow[];
  limits: ListingLimits;
  defaults: ListingLimits;
};

export class AdminSystemSettingsService {
  /** Chỉ quản trị viên được đọc/ghi bảng system_settings; cache public được xóa sau commit. */
  constructor(
    private readonly repository: SettingsRepository,
    private readonly sessions: SessionService,
    private readonly system: SystemSettingsService,
  ) {}

  /** Trả metadata từng khóa cùng giới hạn đã parse và giá trị mặc định để đối chiếu. */
  async get(principal: Principal): Promise<AdminSystemSettings> {
    if (principal.role !== "ADMIN") throw forbidden();
    return this.view();
  }

  /** Khóa User + bảng cấu hình, xác minh lại vai trò trong transaction rồi ghi đủ 5 khóa. */
  async update(
    principal: Principal,
    input: ListingLimitsInput,
  ): Promise<AdminSystemSettings> {
    if (principal.role !== "ADMIN") throw forbidden();
    await this.repository.transaction(async (tx) => {
      await this.repository.lockSystemSettings(tx, principal.userId);
      const current = await this.sessions.requireCurrent(principal, tx);
      if (current.role !== "ADMIN") throw forbidden();
      for (const seed of systemSettingSeeds)
        await this.repository.saveSystemSetting(
          {
            key: seed.key,
            value: String(input[seed.limit]),
            valueType: seed.valueType,
            description: seed.description,
          },
          tx,
        );
    });
    this.system.clearCache();
    return this.view();
  }

  private async view(): Promise<AdminSystemSettings> {
    const rows = await this.repository.systemSettings();
    return {
      settings: rows.map((row) => ({
        key: row.key,
        value: row.value,
        valueType: row.valueType,
        description: row.description,
        updatedAt: row.updatedAt,
      })),
      limits: parseListingLimits(rows),
      defaults: { ...defaultListingLimits },
    };
  }
}
