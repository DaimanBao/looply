import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from '../http/api.config';
import { boolean, choice, record, text } from '../http/api.decode';
import type { ThemePreference, UserSettings, UserSettingsPatch } from '../http/api.models';

const languagePattern = /^[a-z]{2,3}(?:-[A-Z]{2})?$/;

/** Decoder dùng chung cho GET và PATCH preferences; từ chối dữ liệu ngoài contract. */
export function decodeUserSettings(value: unknown): UserSettings {
  const row = record(value);
  const theme = choice<ThemePreference>(row['theme'], ['light', 'dark', 'system']);
  const language = text(row['language']);
  if (!languagePattern.test(language)) throw new Error('Ngôn ngữ cài đặt không hợp lệ.');
  return {
    theme,
    language,
    notifyEmail: boolean(row['notifyEmail']),
    notifyChat: boolean(row['notifyChat']),
  };
}

@Injectable({ providedIn: 'root' })
export class UserSettingsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE);

  /** Lấy preferences hiện tại; server trả defaults khi chưa có hàng. */
  async get(): Promise<UserSettings> {
    const payload = await firstValueFrom(this.http.get<unknown>(`${this.base}/users/me/settings`));
    return decodeUserSettings(payload);
  }

  /** Chỉ gửi các trường thay đổi để backend upsert phần còn lại bằng defaults. */
  async update(patch: UserSettingsPatch): Promise<UserSettings> {
    const payload = await firstValueFrom(
      this.http.patch<unknown>(`${this.base}/users/me/settings`, patch),
    );
    return decodeUserSettings(payload);
  }
}
