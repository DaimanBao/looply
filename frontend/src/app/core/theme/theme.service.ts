import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { SessionService } from '../auth/session.service';
import type { ThemePreference } from '../http/api.models';
import { UserSettingsApi } from '../settings/user-settings.api';

const STORAGE_KEY = 'theme';

function isTheme(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly session = inject(SessionService);
  private readonly api = inject(UserSettingsApi);
  private readonly destroyRef = inject(DestroyRef);
  private mediaQuery?: MediaQueryList;
  private syncedIdentity?: number;
  readonly preference = signal<ThemePreference>('light');
  readonly resolved = signal<'light' | 'dark'>('light');
  readonly busy = signal(false);
  readonly error = signal('');

  /** Khởi tạo ngay từ localStorage để khớp script chống FOUC và đồng bộ server sau đăng nhập. */
  constructor() {
    if (this.browser) {
      const view = this.document.defaultView;
      this.mediaQuery = view?.matchMedia?.('(prefers-color-scheme: dark)');
      if (this.mediaQuery) {
        const listener = () => {
          if (this.preference() === 'system') this.apply();
        };
        this.mediaQuery.addEventListener?.('change', listener);
        this.destroyRef.onDestroy(() => this.mediaQuery?.removeEventListener?.('change', listener));
      }
    }
    this.preference.set(this.readStored());
    this.apply();
    effect(() => {
      const active = this.session.active();
      const token = this.session.token();
      const identity = this.session.identityVersion();
      untracked(() => {
        if (!active || !token) {
          this.syncedIdentity = undefined;
          return;
        }
        if (this.syncedIdentity === identity) return;
        this.syncedIdentity = identity;
        void this.syncFromServer(identity);
      });
    });
  }

  /** Đổi theme lập tức, lưu localStorage và PATCH khi đang có phiên hoạt động. */
  async setTheme(theme: ThemePreference): Promise<void> {
    if (!isTheme(theme) || this.busy()) return;
    this.preference.set(theme);
    this.persist();
    this.apply();
    this.error.set('');
    if (!this.session.active() || !this.session.token()) return;
    this.busy.set(true);
    try {
      await this.api.update({ theme });
    } catch {
      this.error.set('Chưa lưu được cài đặt giao diện. Vui lòng thử lại.');
    } finally {
      this.busy.set(false);
    }
  }

  /** Đổi nhanh giữa sáng và tối cho nút Top Bar; chế độ hệ thống vẫn chọn ở trang Tài khoản. */
  toggle(): Promise<void> {
    return this.setTheme(this.resolved() === 'dark' ? 'light' : 'dark');
  }

  /** GET preferences theo từng danh tính; response của phiên cũ bị bỏ qua. */
  private async syncFromServer(identity: number): Promise<void> {
    try {
      const settings = await this.api.get();
      if (!this.session.active() || this.session.identityVersion() !== identity) return;
      if (!isTheme(settings.theme)) return;
      this.preference.set(settings.theme);
      this.persist();
      this.apply();
    } catch {
      /* Giữ preference local khi chưa gọi được server. */
    }
  }

  private readStored(): ThemePreference {
    if (!this.browser) return 'light';
    try {
      const stored = this.document.defaultView?.localStorage.getItem(STORAGE_KEY);
      return isTheme(stored) ? stored : 'light';
    } catch {
      return 'light';
    }
  }

  private persist(): void {
    if (!this.browser) return;
    try {
      this.document.defaultView?.localStorage.setItem(STORAGE_KEY, this.preference());
    } catch {
      /* Storage bị chặn vẫn cho phép đổi theme trong phiên hiện tại. */
    }
  }

  /** Ghi data-theme lên html để CSS variables chuyển theme cho toàn bộ component. */
  private apply(): void {
    const preference = this.preference();
    const dark = preference === 'dark' || (preference === 'system' && !!this.mediaQuery?.matches);
    const resolved = dark ? 'dark' : 'light';
    this.resolved.set(resolved);
    if (!this.browser) return;
    const html = this.document.documentElement;
    if (!html) return;
    html.dataset['theme'] = resolved;
    html.style.colorScheme = resolved;
    html.style.background = resolved === 'dark' ? '#0b1120' : '#f6f9fc';
  }
}
