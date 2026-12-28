import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SessionService } from '../auth/session.service';
import { UserSettingsApi } from '../settings/user-settings.api';
import { ThemeService } from './theme.service';

const settings = {
  theme: 'light' as const,
  language: 'vi',
  notifyEmail: true,
  notifyChat: true,
};

describe('ThemeService', () => {
  let token: ReturnType<typeof signal<string | null>>;
  let active: ReturnType<typeof signal<boolean>>;
  let identity: number;
  let get: ReturnType<typeof vi.fn>;
  let update: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    token = signal<string | null>('token');
    active = signal(true);
    identity = 1;
    get = vi.fn().mockResolvedValue(settings);
    update = vi.fn().mockResolvedValue(settings);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SessionService,
          useValue: { token, active, identityVersion: () => identity },
        },
        { provide: UserSettingsApi, useValue: { get, update } },
      ],
    });
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('initializes from localStorage and syncs the preference from the server', async () => {
    localStorage.setItem('theme', 'dark');
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    TestBed.tick();
    await Promise.resolve();
    await Promise.resolve();
    expect(get).toHaveBeenCalledWith();
    expect(service.preference()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('persists local changes and PATCHes the server when logged in', async () => {
    update.mockResolvedValue({ ...settings, theme: 'dark' });
    active.set(false);
    const service = TestBed.inject(ThemeService);
    await service.setTheme('dark');
    expect(service.preference()).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(update).not.toHaveBeenCalled();
    active.set(true);
    await service.setTheme('light');
    expect(update).toHaveBeenCalledWith({ theme: 'light' });
  });

  it('keeps the local choice and shows an error when saving fails', async () => {
    active.set(false);
    const service = TestBed.inject(ThemeService);
    active.set(true);
    update.mockRejectedValueOnce(new Error('network'));
    await service.setTheme('dark');
    expect(service.preference()).toBe('dark');
    expect(service.error()).not.toBe('');
    expect(service.busy()).toBe(false);
  });
});
