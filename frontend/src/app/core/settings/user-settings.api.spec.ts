import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { UserSettingsApi, decodeUserSettings } from './user-settings.api';

const settings = {
  theme: 'dark',
  language: 'vi',
  notifyEmail: true,
  notifyChat: false,
};

describe('UserSettingsApi', () => {
  it('reads and patches preferences through authenticated JSON endpoints', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(UserSettingsApi);
    const http = TestBed.inject(HttpTestingController);
    const read = api.get();
    http.expectOne('/api/users/me/settings').flush(settings);
    await expect(read).resolves.toEqual(settings);
    const updated = api.update({ theme: 'system' });
    const patch = http.expectOne('/api/users/me/settings');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ theme: 'system' });
    patch.flush({ ...settings, theme: 'system' });
    await expect(updated).resolves.toEqual({ ...settings, theme: 'system' });
    http.verify();
  });

  it('rejects malformed preference payloads', () => {
    for (const invalid of [
      { ...settings, theme: 'blue' },
      { ...settings, language: 'INVALID' },
      { ...settings, notifyEmail: 'yes' },
      { ...settings, notifyChat: null },
    ])
      expect(() => decodeUserSettings(invalid)).toThrow();
  });
});
