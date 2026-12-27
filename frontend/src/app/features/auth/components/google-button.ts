import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { AuthApi } from '../data-access/auth.api';
import { GoogleIdentityService } from '../data-access/google-identity.service';
import { sessionDestination } from '../../../core/auth/session-destination';
import { ActionState } from '../../../shared/ui/action-state';
import { Feedback } from '../../../shared/ui/feedback';

@Component({
  selector: 'app-google-button',
  imports: [Feedback],
  templateUrl: './google-button.html',
  styleUrl: './google-button.scss',
})
export class GoogleButton implements AfterViewInit {
  private readonly api = inject(AuthApi);
  private readonly identity = inject(GoogleIdentityService);
  private readonly router = inject(Router);
  private readonly button = viewChild<ElementRef<HTMLDivElement>>('button');
  readonly destination = input('/');
  readonly configured = this.identity.configured();
  readonly state = new ActionState();
  readonly mounting = signal(false);

  /** Render nút GIS sau khi vùng chứa có trong DOM; lỗi tải script hiển thị tường minh. */
  ngAfterViewInit(): void {
    if (!this.configured) return;
    void this.mount();
  }

  /** Khởi tạo Google Identity Services với callback nhận id_token. */
  private async mount(): Promise<void> {
    const target = this.button()?.nativeElement;
    if (!target) return;
    this.mounting.set(true);
    try {
      await this.identity.renderButton(target, (credential) => void this.signIn(credential));
    } catch {
      this.state.error.set('Không thể tải Google Sign-In. Vui lòng thử lại.');
    } finally {
      this.mounting.set(false);
    }
  }

  /** Đổi id_token lấy phiên Looply thật rồi chuyển tới trang chủ/feed. */
  private async signIn(credential?: string): Promise<void> {
    if (!credential) {
      this.state.error.set('Không nhận được thông tin xác thực Google. Vui lòng thử lại.');
      return;
    }
    await this.state.run(async () => {
      const tokens = await this.api.googleLogin(credential);
      await this.router.navigateByUrl(sessionDestination(tokens.status, this.destination()));
    });
  }
}
