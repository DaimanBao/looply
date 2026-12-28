import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { PublicConfigService } from '../../../core/config/public-config.service';
import { API_BASE } from '../../../core/http/api.config';
import { DEFAULT_PUBLIC_CONFIG, type PublicConfig } from '../../../core/http/api.models';
import { choice, date, integer, record, text, uuid } from '../../../core/http/api.decode';

export interface MediaUpload {
  id: string;
  type: 'IMAGE' | 'VIDEO';
  expiresAt: string;
}

const invalidUpload = 'Phản hồi upload không hợp lệ.';

/** Kiểm tra TEMP sẵn sàng, loại thực tế và thời hạn trước khi dùng ID trong manifest. */
export function decodeUpload(
  value: unknown,
  limits: PublicConfig = DEFAULT_PUBLIC_CONFIG,
): MediaUpload {
  const row = record(value);
  const id = uuid(row['id'], invalidUpload);
  const type = choice(row['type'], ['IMAGE', 'VIDEO'], invalidUpload);
  const expiresAt = date(row['expiresAt'], invalidUpload);
  if (row['status'] !== 'TEMP') throw new Error(invalidUpload);
  if (type === 'IMAGE') {
    if (row['mimeType'] !== 'image/webp' || row['durationSeconds'] !== null)
      throw new Error(invalidUpload);
  } else {
    if (row['mimeType'] !== 'video/mp4' && row['mimeType'] !== 'video/webm')
      throw new Error(invalidUpload);
    integer(row['durationSeconds'], {
      min: 1,
      max: limits.maxVideoDurationSec,
      message: invalidUpload,
    });
  }
  const sizeBytes = text(row['sizeBytes'], invalidUpload);
  if (!/^[1-9][0-9]*$/.test(sizeBytes)) throw new Error(invalidUpload);
  return { id, type, expiresAt };
}

@Injectable({ providedIn: 'root' })
export class MediaUploadApi {
  private readonly http = inject(HttpClient);
  private readonly config = inject(PublicConfigService);
  private readonly base = inject(API_BASE);

  /** Gửi byte thô qua Auth interceptor; cho phép xử lý video lâu hơn request JSON. */
  upload(file: File) {
    return this.http
      .post<unknown>(`${this.base}/media/listing-uploads`, file, {
        headers: { 'Content-Type': 'application/octet-stream' },
        timeout: 240000,
      })
      .pipe(map((value) => decodeUpload(value, this.config.config())));
  }

  /** Hủy đúng TEMP của uploader; Backend quyết định tệp đã ATTACHED có thể hủy hay không. */
  cancel(id: string) {
    return this.http.delete<void>(`${this.base}/media/listing-uploads/${encodeURIComponent(id)}`);
  }
}
