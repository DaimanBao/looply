import { Component, effect, HostListener, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from './core/auth/session.service';
import { activeGuard, sessionGuard } from './core/auth/auth.guards';
import { sessionDestination } from './core/auth/session-destination';
import { ThemeService } from './core/theme/theme.service';
import { ActionState } from './shared/ui/action-state';
import { BrandLogo } from './shared/ui/brand-logo';
import { Feedback } from './shared/ui/feedback';
import { NotificationCenter } from './features/notification/public-api';
import { ReminderCard } from './features/reminder/public-api';
import { Avatar, ProfileStore } from './features/user/public-api';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    Feedback,
    NotificationCenter,
    ReminderCard,
    BrandLogo,
    Avatar,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly session = inject(SessionService);
  readonly theme = inject(ThemeService);
  readonly profileStore = inject(ProfileStore);
  private readonly router = inject(Router);
  readonly logoutState = new ActionState();

  /** Trạng thái thu gọn thanh bên trên desktop và mở ngăn kéo trên mobile. */
  readonly sidebarCollapsed = signal(false);
  readonly mobileDrawerOpen = signal(false);
  readonly userMenuOpen = signal(false);
  readonly showBackToTop = signal(false);
  readonly quickSearch = signal('');

  /** Rời màn hình riêng khi thu hồi hoặc cookie hết hạn làm mất quyền phía client. */
  constructor() {
    effect(() => {
      if (this.session.active() && !this.profileStore.profile()) {
        void this.profileStore.load().catch(() => {
          /* Giữ chữ cái mặc định nếu chưa tải được hồ sơ. */
        });
      }
      if (this.session.authenticated()) return;
      const guards = this.router.routerState.snapshot.root.firstChild?.routeConfig?.canActivate;
      if (guards?.some((guard) => guard === activeGuard || guard === sessionGuard))
        void this.router.navigateByUrl('/auth/login', { replaceUrl: true });
    });
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    this.showBackToTop.set(window.scrollY > 400);
  }

  toggleSidebar(): void {
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      this.mobileDrawerOpen.update((v) => !v);
    } else {
      this.sidebarCollapsed.update((v) => !v);
    }
  }

  closeMobileDrawer(): void {
    this.mobileDrawerOpen.set(false);
  }

  toggleUserMenu(): void {
    this.userMenuOpen.update((v) => !v);
  }

  closeUserMenu(): void {
    this.userMenuOpen.set(false);
  }

  /** Toggle giao diện nhanh trên Top Bar; ThemeService tự đồng bộ server khi đăng nhập. */
  toggleTheme(): void {
    void this.theme.toggle();
  }

  submitQuickSearch(event: Event): void {
    event.preventDefault();
    const q = this.quickSearch().trim();
    this.closeMobileDrawer();
    void this.router.navigate(['/'], {
      queryParams: q ? { q } : {},
    });
  }

  scrollToTop(): void {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }

  /** Quay về trang đang chờ sau khi phiên được khôi phục tại màn hình đăng nhập. */
  async retrySession(): Promise<void> {
    const url = this.router.url;
    const onLogin = this.router.isActive('/auth/login', {
      paths: 'exact',
      queryParams: 'ignored',
      fragment: 'ignored',
      matrixParams: 'ignored',
    });
    const restored = await this.session.restore();
    if (!restored || !onLogin || this.router.url !== url) return;

    const requested = this.router.parseUrl(url).queryParamMap.get('returnUrl');
    await this.router.navigateByUrl(sessionDestination(this.session.status(), requested), {
      replaceUrl: true,
    });
  }

  /** Giữ lỗi thu hồi hiển thị để có thể thử lại đăng xuất an toàn. */
  async logout(): Promise<void> {
    this.closeUserMenu();
    this.closeMobileDrawer();
    await this.logoutState.run(async () => {
      await firstValueFrom(this.session.logout());
      if (!this.session.authenticated()) await this.router.navigateByUrl('/auth/login');
    });
  }
}
