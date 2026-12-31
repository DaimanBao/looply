import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { SessionService } from '../../../core/auth/session.service';
import { ProfileStore } from '../../user/public-api';

/** Chỉ mở khu vực quản trị cho tài khoản ACTIVE có hồ sơ isAdmin từ server. */
export const adminGuard: CanActivateFn = async (_route, state) => {
  const session = inject(SessionService);
  const router = inject(Router);
  const store = inject(ProfileStore);
  if (!session.active())
    return router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
  let profile = store.profile();
  if (!profile) {
    try {
      profile = await store.load();
    } catch {
      return router.createUrlTree(['/']);
    }
  }
  if (profile.isAdmin) return true;
  return router.createUrlTree(['/']);
};
