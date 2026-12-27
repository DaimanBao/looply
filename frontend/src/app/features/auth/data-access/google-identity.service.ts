import { DOCUMENT } from '@angular/common';
import { Injectable, InjectionToken, inject } from '@angular/core';

declare const GOOGLE_CLIENT_ID: string | undefined;

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleButtonOptions {
  type?: 'standard';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill';
  logo_alignment?: 'left' | 'center';
  width?: number;
}

interface GoogleAccountsId {
  initialize(options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    cancel_on_tap_outside?: boolean;
  }): void;
  renderButton(parent: HTMLElement, options: GoogleButtonOptions): void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

/** Giá trị build-time từ --define; trả rỗng khi app không cấu hình Google. */
export function googleClientIdFromEnvironment(): string {
  return typeof GOOGLE_CLIENT_ID === 'string' ? GOOGLE_CLIENT_ID.trim() : '';
}

export const GOOGLE_CLIENT_ID_TOKEN = new InjectionToken<string>('GOOGLE_CLIENT_ID', {
  providedIn: 'root',
  factory: googleClientIdFromEnvironment,
});

@Injectable({ providedIn: 'root' })
export class GoogleIdentityService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = this.document.defaultView;
  private readonly clientId = inject(GOOGLE_CLIENT_ID_TOKEN);
  private scriptPromise?: Promise<void>;

  /** Báo cho giao diện biết nút Google có thể hiển thị hay chưa. */
  configured(): boolean {
    return this.clientId.trim().length > 0;
  }

  /** Tải Google Identity Services một lần và render nút chuẩn vào vị trí chỉ định. */
  async renderButton(
    target: HTMLElement,
    onCredential: (credential?: string) => void,
    width = 320,
  ): Promise<void> {
    const clientId = this.clientId.trim();
    if (!clientId) throw new Error('Google client ID is not configured.');
    await this.loadScript();
    const accounts = this.browser?.google?.accounts?.id;
    if (!accounts) throw new Error('Google Identity Services is unavailable.');
    accounts.initialize({
      client_id: clientId,
      callback: (response) => onCredential(response.credential),
      cancel_on_tap_outside: true,
    });
    accounts.renderButton(target, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      logo_alignment: 'left',
      width,
    });
  }

  /** Nạp script GIS đúng một lần, dọn thẻ lỗi để lần mở lại trang có thể thử lại. */
  private loadScript(): Promise<void> {
    const browser = this.browser;
    if (!browser) return Promise.reject(new Error('Browser is unavailable.'));
    if (browser.google?.accounts?.id) return Promise.resolve();
    if (this.scriptPromise) return this.scriptPromise;
    const existing = this.document.querySelector<HTMLScriptElement>(
      'script[data-looply-google-gsi]',
    );
    const script = existing ?? this.document.createElement('script');
    script.dataset['looplyGoogleGsi'] = 'true';
    if (!existing) {
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
    }
    this.scriptPromise = new Promise<void>((resolve, reject) => {
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener(
        'error',
        () => {
          this.scriptPromise = undefined;
          script.remove();
          reject(new Error('Google Identity Services failed to load.'));
        },
        { once: true },
      );
      if (!existing) this.document.head.appendChild(script);
    });
    return this.scriptPromise;
  }
}
