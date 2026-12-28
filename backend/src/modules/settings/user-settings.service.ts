import type { Principal, SessionService } from "../auth";
import type { SettingsRepository } from "./settings.repository";
import type { UserSettingsPatch } from "./settings.schema";
import { validTheme } from "./settings.schema";
import { defaultUserSettings, type UserSettingsValues } from "./settings.types";

export class UserSettingsService {
  /** Chỉ đọc/ghi preferences của chính chủ thể đã xác thực. */
  constructor(
    private readonly repository: SettingsRepository,
    private readonly sessions: SessionService,
  ) {}

  /** Trả defaults ổn định khi chưa có hàng; không tự tạo dữ liệu chỉ vì GET. */
  async get(principal: Principal): Promise<UserSettingsValues> {
    const row = await this.repository.userSettings(principal.userId);
    if (!row) return { ...defaultUserSettings };
    return {
      theme: validTheme(row.theme),
      language: row.language,
      notifyEmail: row.notifyEmail,
      notifyChat: row.notifyChat,
    };
  }

  /** Upsert dưới khóa User và xác minh phiên còn hiệu lực trước khi ghi. */
  async update(principal: Principal, patch: UserSettingsPatch): Promise<UserSettingsValues> {
    return this.repository.transaction(async (tx) => {
      await this.repository.lockUser(tx, principal.userId);
      await this.sessions.requireCurrent(principal, tx);
      const row = await this.repository.upsertUserSettings(principal.userId, patch, tx);
      return {
        theme: validTheme(row.theme),
        language: row.language,
        notifyEmail: row.notifyEmail,
        notifyChat: row.notifyChat,
      };
    });
  }
}
