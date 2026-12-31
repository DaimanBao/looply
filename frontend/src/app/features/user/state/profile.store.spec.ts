import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import type { PrivateProfile } from '../../../core/http/api.models';
import { UserApi } from '../data-access/user.api';
import { ProfileStore } from './profile.store';

const previousProfile: PrivateProfile = {
  id: 'previous-owner',
  username: 'previous_owner',
  displayName: 'Previous owner',
  bio: null,
  province: null,
  avatarUrl: null,
  followers: 0,
  following: 0,
  email: 'private@example.com',
  emailVerifiedAt: null,
  phone: null,
  phoneVerifiedAt: null,
  status: 'ACTIVE',
  isAdmin: false,
  deletionRequestedAt: null,
  usernameChangedAt: null,
};

describe('Private profile cache', () => {
  it('retains a profile across token rotation for the same session', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UserApi, useValue: { me: () => Promise.resolve(previousProfile) } },
      ],
    });
    const session = TestBed.inject(SessionService);
    session.accept({ accessToken: 'owner', expiresIn: 900, status: 'ACTIVE' });
    const store = TestBed.inject(ProfileStore);
    await store.load();
    const refresh = firstValueFrom(session.refresh());
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/refresh')
      .flush({ accessToken: 'rotated', expiresIn: 900, status: 'ACTIVE' });
    await refresh;
    expect(store.profile()).toBe(previousProfile);
    store.invalidate();
    expect(store.profile()).toBeNull();
  });

  it.each(['direct login', 'logout and login', 'logout'])(
    'isolates the existing cache synchronously during %s',
    async (scenario) => {
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: UserApi, useValue: { me: () => Promise.resolve(previousProfile) } },
        ],
      });
      const session = TestBed.inject(SessionService);
      session.accept({ accessToken: 'owner', expiresIn: 900, status: 'ACTIVE' });
      const store = TestBed.inject(ProfileStore);
      TestBed.tick();
      await store.load();
      expect(store.profile()).toEqual(previousProfile);
      if (scenario !== 'direct login') session.clear();
      if (scenario !== 'logout')
        session.accept({ accessToken: 'another-owner', expiresIn: 900, status: 'ACTIVE' });
      expect(store.profile()).toBeNull();
      TestBed.tick();
      expect(store.profile()).toBeNull();
    },
  );

  it.each(['read', 'mutation', 'another login'])(
    'does not cache an old owner response after %s loses authority',
    async (scenario) => {
      let resolveProfile!: (profile: PrivateProfile) => void;
      const response = new Promise<PrivateProfile>((resolve) => {
        resolveProfile = resolve;
      });
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: UserApi, useValue: { me: () => response } },
        ],
      });
      const session = TestBed.inject(SessionService);
      session.accept({ accessToken: 'owner', expiresIn: 900, status: 'ACTIVE' });
      const store = TestBed.inject(ProfileStore);
      TestBed.tick();
      const loading = scenario === 'read' ? store.load() : store.retainResponse(() => response);
      // Theo dõi rejection trước khi hoàn tất yêu cầu cũ.
      const settled = loading.catch(() => undefined);
      session.clear();
      if (scenario === 'another login')
        session.accept({ accessToken: 'another-owner', expiresIn: 900, status: 'ACTIVE' });
      TestBed.tick();
      resolveProfile(previousProfile);
      await settled;
      expect(store.profile()).toBeNull();
    },
  );
});
