import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { defer, firstValueFrom, from, type Observable } from 'rxjs';
import { API_TIMEOUT_MS } from '../http/api.config';

const COOKIE_REVISION_KEY = 'looply:auth-cookie-revision';

@Injectable({ providedIn: 'root' })
export class SessionCookie {
  private readonly browser = inject(DOCUMENT).defaultView;
  private readonly timeout = inject(API_TIMEOUT_MS);

  /** Giữ khóa của trình duyệt qua response Set-Cookie, tự giải phóng khi tab đóng. */
  exclusive<T>(request: () => Observable<T>): Observable<T> {
    return defer(() => {
      const locks = this.browser?.navigator.locks;
      if (!locks) return request();
      const result = locks.request(
        COOKIE_REVISION_KEY,
        { signal: AbortSignal.timeout(this.timeout) },
        /** Chỉ giải phóng khóa sau khi đọc xong response đã cập nhật cookie. */
        () => firstValueFrom(request()),
      );
      return from(Promise.resolve(result));
    });
  }

  /** Đọc số hiệu ngẫu nhiên của lần đổi phiên; luân chuyển cùng phiên giữ nguyên số hiệu. */
  revision(): string | null {
    try {
      return this.browser?.localStorage.getItem(COOKIE_REVISION_KEY) ?? null;
    } catch {
      // Trình duyệt có thể chặn storage. Phiên HttpOnly vẫn dùng được trong tab hiện tại.
      return null;
    }
  }

  /** Chỉ lưu marker ngẫu nhiên để các tab nhận biết cookie đã thay đổi. */
  changed(): string | null {
    if (!this.browser) return null;
    try {
      const revision = this.browser.crypto.randomUUID();
      this.browser.localStorage.setItem(COOKIE_REVISION_KEY, revision);
      return revision;
    } catch {
      return this.revision();
    }
  }

  /** Đăng ký báo thay phiên ở tab khác và cho phép hủy listener cùng vòng đời service. */
  observe(update: () => void): () => void {
    /** Việc xóa toàn bộ storage cũng làm marker cũ mất hiệu lực. */
    const changed = (event: StorageEvent) => {
      if (event.key === COOKIE_REVISION_KEY || event.key === null) update();
    };
    this.browser?.addEventListener('storage', changed);
    return () => this.browser?.removeEventListener('storage', changed);
  }
}
