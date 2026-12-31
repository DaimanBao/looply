import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from '../../../core/http/api.config';
import { choice, date, record, text } from '../../../core/http/api.decode';
import type {
  AdminSystemSettings,
  PublicConfig,
  SystemSettingEntry,
} from '../../../core/http/api.models';
import { decodePublicConfig } from '../../../core/config/public-config.service';

function decodeSettingEntry(value: unknown): SystemSettingEntry {
  const row = record(value);
  return {
    key: text(row['key']),
    value: text(row['value']),
    valueType: choice(row['valueType'], ['number', 'boolean', 'string'] as const),
    description: text(row['description']),
    updatedAt: date(row['updatedAt']),
  };
}

/** Kiểm tra đầy đủ metadata khóa cấu hình trước khi hiển thị hoặc gửi ngược. */
export function decodeAdminSystemSettings(value: unknown): AdminSystemSettings {
  const row = record(value);
  const settings = row['settings'];
  if (!Array.isArray(settings)) throw new Error('Phản hồi cấu hình hệ thống không hợp lệ.');
  return {
    settings: settings.map(decodeSettingEntry),
    limits: decodePublicConfig(row['limits']),
    defaults: decodePublicConfig(row['defaults']),
  };
}

@Injectable({ providedIn: 'root' })
export class AdminSystemSettingsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE);

  /** Đọc metadata và giới hạn hiện tại; endpoint tự chặn 403 cho tài khoản không phải admin. */
  async get(): Promise<AdminSystemSettings> {
    const payload = await firstValueFrom(
      this.http.get<unknown>(`${this.base}/admin/system-settings`),
    );
    return decodeAdminSystemSettings(payload);
  }

  /** PATCH đủ 5 khóa; server trả lại trạng thái chuẩn và xóa cache public trong cùng tiến trình. */
  async update(limits: PublicConfig): Promise<AdminSystemSettings> {
    const payload = await firstValueFrom(
      this.http.patch<unknown>(`${this.base}/admin/system-settings`, limits),
    );
    return decodeAdminSystemSettings(payload);
  }
}
