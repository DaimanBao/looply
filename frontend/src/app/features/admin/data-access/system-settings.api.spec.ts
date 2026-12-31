import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  AdminSystemSettingsApi,
  decodeAdminSystemSettings,
} from './system-settings.api';

const limits = {
  maxImages: 4,
  maxVideos: 2,
  maxImageSizeMb: 6,
  maxVideoSizeMb: 12,
  maxVideoDurationSec: 45,
};

const payload = {
  settings: [
    {
      key: 'listing.max_images',
      value: '4',
      valueType: 'number',
      description: 'Số ảnh tối đa mỗi bài đăng',
      updatedAt: '2026-12-31T00:00:00.000Z',
    },
  ],
  limits,
  defaults: {
    maxImages: 3,
    maxVideos: 1,
    maxImageSizeMb: 5,
    maxVideoSizeMb: 10,
    maxVideoDurationSec: 30,
  },
};

describe('AdminSystemSettingsApi', () => {
  it('reads and updates system settings with full payload decoding', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(AdminSystemSettingsApi);
    const http = TestBed.inject(HttpTestingController);

    const getPending = api.get();
    const getRequest = http.expectOne('/api/admin/system-settings');
    expect(getRequest.request.method).toBe('GET');
    getRequest.flush(payload);
    await expect(getPending).resolves.toEqual(payload);

    const updatePending = api.update(limits);
    const patchRequest = http.expectOne('/api/admin/system-settings');
    expect(patchRequest.request.method).toBe('PATCH');
    expect(patchRequest.request.body).toEqual(limits);
    patchRequest.flush(payload);
    await expect(updatePending).resolves.toEqual(payload);
    http.verify();
  });

  it('rejects malformed settings metadata', () => {
    expect(() => decodeAdminSystemSettings({ ...payload, settings: {} })).toThrow();
    expect(() =>
      decodeAdminSystemSettings({
        ...payload,
        settings: [{ ...payload.settings[0], valueType: 'invalid' }],
      }),
    ).toThrow();
    expect(() =>
      decodeAdminSystemSettings({ ...payload, limits: { ...limits, maxImages: 0 } }),
    ).toThrow();
  });
});
