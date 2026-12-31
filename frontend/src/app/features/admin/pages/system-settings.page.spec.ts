import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { PublicConfigService } from '../../../core/config/public-config.service';
import type { AdminSystemSettings } from '../../../core/http/api.models';
import { AdminSystemSettingsApi } from '../data-access/system-settings.api';
import { SystemSettingsPage } from './system-settings.page';

const limits = {
  maxImages: 4,
  maxVideos: 2,
  maxImageSizeMb: 6,
  maxVideoSizeMb: 12,
  maxVideoDurationSec: 45,
};
const defaults = {
  maxImages: 3,
  maxVideos: 1,
  maxImageSizeMb: 5,
  maxVideoSizeMb: 10,
  maxVideoDurationSec: 30,
};
const payload: AdminSystemSettings = {
  settings: Object.entries(limits).map(([key, value]) => ({
    key: `listing.${key}`,
    value: String(value),
    valueType: 'number',
    description: 'Mô tả cấu hình',
    updatedAt: '2026-12-31T00:00:00.000Z',
  })),
  limits,
  defaults,
};

describe('SystemSettingsPage', () => {
  it('loads settings, disables save until changed, validates and reflects saved limits', async () => {
    const update = vi.fn().mockImplementation(async (next: typeof limits) => ({
      ...payload,
      limits: next,
      settings: payload.settings.map((entry) => ({ ...entry, value: '5' })),
    }));
    const apply = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AdminSystemSettingsApi, useValue: { get: vi.fn().mockResolvedValue(payload), update } },
        { provide: PublicConfigService, useValue: { apply, config: signal(limits) } },
      ],
    });
    const fixture = TestBed.createComponent(SystemSettingsPage);
    const page = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(page.loading.busy()).toBe(false));
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const inputs = Array.from(element.querySelectorAll<HTMLInputElement>('input[type="number"]'));
    const submit = element.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(inputs).toHaveLength(5);
    expect(inputs.map((input) => input.value)).toEqual(['4', '2', '6', '12', '45']);
    expect(submit?.disabled).toBe(true);
    expect(element.textContent).toContain('Chưa có thay đổi nào cần lưu.');

    page.form.patchValue({ maxImages: 99 });
    fixture.detectChanges();
    expect(page.form.controls.maxImages.invalid).toBe(true);
    expect(submit?.disabled).toBe(true);

    page.form.patchValue({ maxImages: 5 });
    fixture.detectChanges();
    expect(submit?.disabled).toBe(false);
    await page.save();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledWith({ ...limits, maxImages: 5 });
    expect(apply).toHaveBeenCalledWith({ ...limits, maxImages: 5 });
    expect(page.state.message()).toBe('Đã lưu cấu hình hệ thống.');
    expect(submit?.disabled).toBe(true);
  });

  it('restores system defaults into the form without saving until the admin confirms', async () => {
    const update = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AdminSystemSettingsApi, useValue: { get: vi.fn().mockResolvedValue(payload), update } },
        { provide: PublicConfigService, useValue: { apply: vi.fn(), config: signal(limits) } },
      ],
    });
    const fixture = TestBed.createComponent(SystemSettingsPage);
    const page = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(page.loading.busy()).toBe(false));
    fixture.detectChanges();

    page.restoreDefaults();
    fixture.detectChanges();
    expect(page.form.getRawValue()).toEqual(defaults);
    expect(update).not.toHaveBeenCalled();
    expect(page.canSave()).toBe(true);
  });
});
