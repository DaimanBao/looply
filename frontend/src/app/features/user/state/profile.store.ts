import { Injectable, inject, linkedSignal } from '@angular/core';
import { UserApi } from '../data-access/user.api';
import type { PrivateProfile } from '../../../core/http/api.models';
import { SessionService } from '../../../core/auth/session.service';

@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private readonly api = inject(UserApi);
  private readonly session = inject(SessionService);
  private readonly cached = linkedSignal<number, PrivateProfile | null>({
    source: () => this.session.identityVersion(),
    computation: () => null,
  });
  readonly profile = this.cached.asReadonly();

  /** Cho phép trang xóa dữ liệu cũ trước khi tải lại hoặc khi request báo mất quyền. */
  invalidate(): void {
    this.cached.set(null);
  }

  /** Lấy dữ liệu chủ hiện tại trên mỗi trang bảo vệ thay vì giữ cache người dùng khác. */
  async load(): Promise<PrivateProfile> {
    return this.retainResponse(() => this.api.me());
  }

  /** Chỉ áp dụng đọc và thay đổi khi lượt đăng nhập ban đầu vẫn sở hữu cache. */
  async retainResponse(request: () => Promise<PrivateProfile>): Promise<PrivateProfile> {
    const identityVersion = this.session.identityVersion();
    const profile = await request();
    if (identityVersion !== this.session.identityVersion() || !this.session.authenticated())
      throw new Error('Phiên đã thay đổi.');
    this.cached.set(profile);
    return profile;
  }
}
