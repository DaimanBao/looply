import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { LoginPage } from './login.page';

describe('LoginPage', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  it('validates only the active SMS tab and shows errors for missing phone/OTP', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    const page = fixture.componentInstance;
    element.querySelectorAll<HTMLButtonElement>('.tabs button')[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(page.mode()).toBe('phone');
    expect(page.form.controls.username.hasError('required')).toBe(false);
    expect(page.form.controls.password.hasError('required')).toBe(false);
    const form = element.querySelector('form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(page.state.error()).toContain('Nhập số điện thoại hợp lệ');
    expect(element.querySelector('app-feedback .notice.error')?.textContent).toContain(
      'Nhập số điện thoại hợp lệ',
    );
    http.expectNone('/api/auth/login/phone');
    const phoneInput = element.querySelector<HTMLInputElement>('input[type="tel"]')!;
    phoneInput.value = '+84901234567';
    phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(page.form.valid).toBe(true);
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(page.state.error()).toContain('mã xác minh');
    http.expectNone('/api/auth/login/phone');
    http.verify();
  });
  it('syncs OTP proof from the code input and sends SMS login request', async () => {
    const navigation = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    const page = fixture.componentInstance;
    element.querySelectorAll<HTMLButtonElement>('.tabs button')[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    const phoneInput = element.querySelector<HTMLInputElement>('input[type="tel"]')!;
    phoneInput.value = '+84901234567';
    phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(page.form.valid).toBe(true);
    element.querySelector<HTMLButtonElement>('app-otp-input .otp-panel button')!.click();
    http.expectOne('/api/auth/otp/request').flush({ challengeId: 'challenge-1', expiresIn: 300 });
    await fixture.whenStable();
    fixture.detectChanges();
    const codeInput = element.querySelector<HTMLInputElement>('input[autocomplete="one-time-code"]')!;
    codeInput.value = '123456';
    codeInput.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(page.proof()).toEqual({ challengeId: 'challenge-1', code: '123456' });
    element
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne('/api/auth/login/phone');
    expect(request.request.body).toEqual({
      phone: '+84901234567',
      challengeId: 'challenge-1',
      code: '123456',
    });
    request.flush({ accessToken: 'test-token', expiresIn: 900, status: 'ACTIVE' });
    await fixture.whenStable();
    expect(navigation).toHaveBeenCalled();
    http.verify();
    fixture.destroy();
  });
});
