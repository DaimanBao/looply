import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { SessionService } from '../../../core/auth/session.service';
import type { PrivateProfile } from '../../../core/http/api.models';
import { ProfileStore } from '../../user/public-api';
import { adminGuard } from './admin.guard';

function profile(isAdmin: boolean): PrivateProfile {
  return {
    id: 'owner',
    username: 'owner',
    displayName: 'Owner',
    bio: null,
    province: null,
    avatarUrl: null,
    followers: 0,
    following: 0,
    email: 'owner@example.test',
    emailVerifiedAt: null,
    phone: null,
    phoneVerifiedAt: null,
    status: 'ACTIVE',
    isAdmin,
    deletionRequestedAt: null,
    usernameChangedAt: null,
  };
}

function setup(store: {
  profile: ReturnType<typeof signal<PrivateProfile | null>>;
  load: ReturnType<typeof vi.fn>;
}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ProfileStore, useValue: store },
    ],
  });
  return TestBed.inject(Router);
}

describe('Admin area guard', () => {
  it('redirects guests while allowing an active admin profile', async () => {
    const profileSignal = signal<PrivateProfile | null>(null);
    const load = vi.fn().mockResolvedValue(profile(true));
    const router = setup({ profile: profileSignal, load });
    const route = router.routerState.snapshot.root;
    expect(
      String(
        await TestBed.runInInjectionContext(() =>
          adminGuard(route, { url: '/admin/system-settings', root: route }),
        ),
      ),
    ).toContain('/auth/login');

    TestBed.inject(SessionService).accept({
      accessToken: 'admin-token',
      expiresIn: 900,
      status: 'ACTIVE',
    });
    expect(
      await TestBed.runInInjectionContext(() =>
        adminGuard(route, { url: '/admin/system-settings', root: route }),
      ),
    ).toBe(true);
    expect(load).toHaveBeenCalledOnce();
  });

  it('redirects non-admin profiles and failed profile loads away from admin routes', async () => {
    const profileSignal = signal<PrivateProfile | null>(profile(false));
    const load = vi.fn().mockResolvedValue(profile(false));
    const router = setup({ profile: profileSignal, load });
    TestBed.inject(SessionService).accept({
      accessToken: 'user-token',
      expiresIn: 900,
      status: 'ACTIVE',
    });
    const route = router.routerState.snapshot.root;
    expect(
      String(
        await TestBed.runInInjectionContext(() =>
          adminGuard(route, { url: '/admin/system-settings', root: route }),
        ),
      ),
    ).toBe('/');

    profileSignal.set(null);
    load.mockRejectedValue(new Error('failed'));
    expect(
      String(
        await TestBed.runInInjectionContext(() =>
          adminGuard(route, { url: '/admin/system-settings', root: route }),
        ),
      ),
    ).toBe('/');
  });
});
