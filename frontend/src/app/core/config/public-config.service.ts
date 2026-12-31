import { HttpClient } from '@angular/common/http';
import { Injectable, Injector, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from '../http/api.config';
import { integer, record } from '../http/api.decode';
import { DEFAULT_PUBLIC_CONFIG, type PublicConfig } from '../http/api.models';

/** Kiểm tra contract PublicConfig trước khi dùng giá trị cho validation/hint phía client. */
export function decodePublicConfig(value: unknown): PublicConfig {
  const row = record(value);
  return {
    maxImages: integer(row['maxImages'], { min: 1, max: 20 }),
    maxVideos: integer(row['maxVideos'], { min: 0, max: 10 }),
    maxImageSizeMb: integer(row['maxImageSizeMb'], { min: 1, max: 500 }),
    maxVideoSizeMb: integer(row['maxVideoSizeMb'], { min: 1, max: 1000 }),
    maxVideoDurationSec: integer(row['maxVideoDurationSec'], { min: 1, max: 3600 }),
  };
}

@Injectable({ providedIn: 'root' })
export class PublicConfigService {
  // Injector giữ service dùng được trong unit test không cấu hình HTTP client.
  private readonly injector = inject(Injector);
  private pending?: Promise<void>;
  readonly config = signal<PublicConfig>({ ...DEFAULT_PUBLIC_CONFIG });

  /** Tải cấu hình public một lần lúc app khởi động; lỗi mạng giữ fallback an toàn. */
  load(): Promise<void> {
    this.pending ??= this.fetch();
    return this.pending;
  }

  /** Áp dụng giá trị vừa lưu từ API quản trị để editor phản ánh ngay không cần tải lại trang. */
  apply(config: PublicConfig): void {
    this.config.set({ ...config });
  }

  /** Buộc đọc lại endpoint public khi cần đồng bộ nguồn chuẩn từ server. */
  async refresh(): Promise<void> {
    this.pending = undefined;
    await this.load();
  }

  private async fetch(): Promise<void> {
    try {
      const http = this.injector.get(HttpClient);
      const base = this.injector.get(API_BASE);
      const payload = await firstValueFrom(http.get<unknown>(`${base}/config/public`));
      this.config.set(decodePublicConfig(payload));
    } catch {
      /* Giữ giới hạn mặc định khi API cấu hình chưa sẵn sàng. */
    }
  }
}
