import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ThemeService } from '../../../core/theme/theme.service';
import { ProfileStore } from '../state/profile.store';
import { AccountPage } from './account.page';

describe('Account theme settings', () => {
  it('renders Sáng/Tối/Theo hệ thống and delegates selection to ThemeService', async () => {
    const preference = signal<'light' | 'dark' | 'system'>('light');
    const busy = signal(false);
    const error = signal('');
    const setTheme = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ProfileStore,
          useValue: {
            profile: signal(null),
            invalidate: vi.fn(),
            load: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: ThemeService,
          useValue: { preference, busy, error, setTheme },
        },
      ],
    });
    const fixture = TestBed.createComponent(AccountPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.tabs button',
      ),
    );
    expect(buttons.map((button) => button.textContent?.trim())).toEqual([
      'Sáng',
      'Tối',
      'Theo hệ thống',
    ]);
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    buttons[1].click();
    expect(setTheme).toHaveBeenCalledWith('dark');
  });
});
