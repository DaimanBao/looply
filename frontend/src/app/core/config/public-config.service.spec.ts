import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PublicConfigService, decodePublicConfig } from './public-config.service';
import { DEFAULT_PUBLIC_CONFIG } from '../http/api.models';

describe('PublicConfigService', () => {
  it('fetches public limits once and caches the request', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(PublicConfigService);
    const http = TestBed.inject(HttpTestingController);
    const first = service.load();
    const request = http.expectOne('/api/config/public');
    request.flush({
      maxImages: 4,
      maxVideos: 2,
      maxImageSizeMb: 6,
      maxVideoSizeMb: 12,
      maxVideoDurationSec: 45,
    });
    await first;
    await service.load();
    expect(service.config()).toEqual({
      maxImages: 4,
      maxVideos: 2,
      maxImageSizeMb: 6,
      maxVideoSizeMb: 12,
      maxVideoDurationSec: 45,
    });
    http.verify();
  });

  it('keeps safe fallbacks for unavailable or malformed responses', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(PublicConfigService);
    const http = TestBed.inject(HttpTestingController);
    const pending = service.load();
    http.expectOne('/api/config/public').flush(null, { status: 503, statusText: 'Unavailable' });
    await pending;
    expect(service.config()).toEqual(DEFAULT_PUBLIC_CONFIG);
    expect(() => decodePublicConfig({ maxImages: 0 })).toThrow();
    http.verify();
  });

  it('applies saved admin limits and can refresh from the public endpoint', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(PublicConfigService);
    const http = TestBed.inject(HttpTestingController);
    const updated = {
      maxImages: 5,
      maxVideos: 2,
      maxImageSizeMb: 7,
      maxVideoSizeMb: 14,
      maxVideoDurationSec: 60,
    };
    service.apply(updated);
    expect(service.config()).toEqual(updated);
    const pending = service.refresh();
    http.expectOne('/api/config/public').flush(updated);
    await pending;
    expect(service.config()).toEqual(updated);
    http.verify();
  });
});
