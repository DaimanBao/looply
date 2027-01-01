import { Component, effect, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthApi } from '../data-access/auth.api';
import { sessionDestination } from '../../../core/auth/session-destination';
import type { OtpProof } from '../../../core/http/api.models';
import { usernameValidator, phoneValidator } from '../../../shared/validation/account.validators';
import { ActionState } from '../../../shared/ui/action-state';
import { Feedback } from '../../../shared/ui/feedback';
import { OtpInput } from '../components/otp-input';
import { GoogleButton } from '../components/google-button';

@Component({
  imports: [ReactiveFormsModule, RouterLink, Feedback, OtpInput, GoogleButton],
  templateUrl: './login.page.html',
})
export class LoginPage {
  private readonly api = inject(AuthApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly deletionRequested = this.route.snapshot.queryParamMap.has('deletionRequested');
  readonly returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
  readonly state = new ActionState();
  readonly mode = signal<'password' | 'phone'>('password');
  readonly proof = signal<OtpProof | null>(null);
  readonly form = new FormGroup({
    username: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, usernameValidator],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(512)],
    }),
    phone: new FormControl('', { nonNullable: true }),
  });

  get phone(): FormControl<string> {
    return this.form.controls.phone;
  }

  /** Chỉ giữ validator cho các field đang hiển thị theo tab đăng nhập. */
  constructor() {
    effect(() => {
      const phoneMode = this.mode() === 'phone';
      this.form.controls.username.setValidators(
        phoneMode ? [] : [Validators.required, usernameValidator],
      );
      this.form.controls.password.setValidators(
        phoneMode ? [] : [Validators.required, Validators.maxLength(512)],
      );
      this.form.controls.phone.setValidators(
        phoneMode ? [Validators.required, phoneValidator] : [],
      );
      this.form.controls.username.updateValueAndValidity({ emitEvent: false });
      this.form.controls.password.updateValueAndValidity({ emitEvent: false });
      this.form.controls.phone.updateValueAndValidity({ emitEvent: false });
    });
  }

  setMode(mode: 'password' | 'phone'): void {
    if (this.mode() === mode) return;
    this.mode.set(mode);
    this.proof.set(null);
    this.state.error.set('');
    this.form.markAsUntouched();
  }

  /** Trao đổi credential đã chọn và đưa tài khoản chờ xóa đến màn hình hủy. */
  async submit(): Promise<void> {
    const phoneMode = this.mode() === 'phone';
    if (phoneMode) {
      this.form.controls.phone.markAsTouched();
      if (this.form.controls.phone.invalid) {
        this.state.error.set(
          'Nhập số điện thoại hợp lệ theo định dạng quốc tế, ví dụ +84901234567.',
        );
        return;
      }
      if (!this.proof()) {
        this.state.error.set('Gửi và nhập mã xác minh gồm 6 chữ số để đăng nhập.');
        return;
      }
    } else {
      if (this.form.controls.username.invalid || this.form.controls.password.invalid) {
        this.form.markAllAsTouched();
        this.state.error.set('Nhập tên đăng nhập và mật khẩu hợp lệ.');
        return;
      }
    }
    await this.state.run(async () => {
      const proof = this.proof();
      const tokens = phoneMode
        ? proof && (await this.api.phoneLogin(this.form.controls.phone.value, proof))
        : await this.api.login(
            this.form.controls.username.value,
            this.form.controls.password.value,
          );
      if (!tokens) return;
      this.form.controls.password.reset();
      this.proof.set(null);
      const requested = this.route.snapshot.queryParamMap.get('returnUrl');
      await this.router.navigateByUrl(sessionDestination(tokens.status, requested));
    });
  }
}
