import { HttpBackend, HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import {
  Observable,
  catchError,
  defer,
  finalize,
  firstValueFrom,
  map,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { API_BASE, API_TIMEOUT_MS } from '../http/api.config';
import { decodeTokens } from '../http/api.decode';
import type { AccountStatus, SessionTokens } from '../http/api.models';
import { SessionCookie } from './session-cookie';

/** Claim chỉ dùng để đối chiếu hai response của Auth, toàn bộ xác thực JWT vẫn do backend thực hiện. */
function accessSessionId(token: string | null): string | undefined {
  const payload = token?.split('.')[1];
  if (!payload) return undefined;
  try {
    const decoded: unknown = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')));
    if (
      typeof decoded === 'object' &&
      decoded &&
      'sid' in decoded &&
      typeof decoded.sid === 'string'
    )
      return decoded.sid;
  } catch {
    return undefined;
  }
  return undefined;
}

@Injectable({ providedIn: 'root' })
export class SessionService {
  // Bỏ qua interceptor cho endpoint chỉ cookie để tránh vòng phụ thuộc hoặc đệ quy refresh.
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly base = inject(API_BASE);
  private readonly timeout = inject(API_TIMEOUT_MS);
  private readonly cookie = inject(SessionCookie);
  private readonly accessToken = signal<string | null>(null);
  private readonly accountStatus = signal<AccountStatus | null>(null);
  private refreshRequest?: Observable<SessionTokens>;
  private readonly generation = signal(0);
  private expiresAt = 0;
  private loggingOut = false;
  private cookieRevision = this.cookie.revision();
  readonly token = this.accessToken.asReadonly();
  readonly status = this.accountStatus.asReadonly();
  readonly authenticated = computed(() => this.token() !== null);
  readonly active = computed(() => this.status() === 'ACTIVE');
  readonly startupError = signal(false);

  /** Tab cũ hạ quyền cục bộ khi cookie chung đã thay, kể cả khi access token chưa hết hạn. */
  constructor() {
    inject(DestroyRef).onDestroy(
      this.cookie.observe(() => {
        if (this.authenticated() && this.cookieRevision !== this.cookie.revision()) this.clear();
      }),
    );
  }

  /** Nhận diện ranh giới đăng nhập/xóa quyền, không coi luân chuyển token thường là danh tính mới. */
  identityVersion(): number {
    return this.generation();
  }

  /** Phân biệt credential dùng một lần sai với phiên bị thu hồi mà không phát lại thay đổi. */
  validateAuthority(): Observable<void> {
    const generation = this.identityVersion();
    const token = this.token();
    if (!token) return of(undefined);
    return this.http
      .get<unknown>(`${this.base}/users/me`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: this.timeout,
      })
      .pipe(
        map(() => undefined),
        catchError((error: unknown) => {
          if (
            error instanceof HttpErrorResponse &&
            error.status === 401 &&
            generation === this.identityVersion() &&
            this.token() === token
          )
            this.clear();
          return of(undefined);
        }),
      );
  }

  /** Chỉ áp dụng response API đã kiểm tra; tài khoản chờ xóa không ngầm trở lại hoạt động. */
  accept(payload: unknown): SessionTokens {
    this.cookieRevision = this.cookie.changed();
    this.clear();
    return this.install(decodeTokens(payload));
  }

  /** Giữ khóa tới khi cookie và danh tính từ đăng nhập hoặc đăng ký cùng được áp dụng. */
  establish(request: () => Observable<unknown>): Promise<SessionTokens> {
    return firstValueFrom(
      this.cookie.exclusive(() => request().pipe(map((value) => this.accept(value)))),
    );
  }

  /** Hoàn tất thao tác server thu hồi cookie đúng phiên, rồi báo các tab khác đã mất quyền. */
  revokeCookieOn<T>(
    request: () => Observable<T>,
    generation = this.identityVersion(),
  ): Observable<T> {
    const revision = this.authenticated() ? this.cookieRevision : this.cookie.revision();
    return this.cookie.exclusive(() => {
      if (generation !== this.identityVersion() || revision !== this.cookie.revision())
        return throwError(() => new Error('Phiên đã thay đổi.'));
      return request().pipe(tap(() => this.cookieRevoked()));
    });
  }

  /** Chỉ thông báo sau khi server đã xóa cookie hoặc thu hồi phiên thành công. */
  private cookieRevoked(): void {
    this.cookieRevision = this.cookie.changed();
    this.clear();
  }

  /** Áp dụng phiên đã kiểm tra, để bên gọi kiểm soát vô hiệu hóa response cũ. */
  private install(tokens: SessionTokens): SessionTokens {
    if (tokens.status === 'DELETING' || tokens.status === 'DELETED') {
      this.clear();
      throw new Error('Tài khoản đã ngừng hoạt động.');
    }
    this.accessToken.set(tokens.accessToken);
    this.expiresAt = Date.now() + tokens.expiresIn * 1000;
    this.accountStatus.set(tokens.status);
    this.startupError.set(false);
    return tokens;
  }

  /** Vô hiệu hóa response refresh đang chạy cùng quyền trong bộ nhớ. */
  clear(): void {
    this.generation.update((generation) => generation + 1);
    this.expiresAt = 0;
    this.accessToken.set(null);
    this.accountStatus.set(null);
  }

  /** Refresh trước khi gửi thay đổi, tránh phát lại OTP/proof dùng một lần sau hết hạn. */
  expiresSoon(): boolean {
    return this.expiresAt <= Date.now() + 30000;
  }

  /** Dùng chung một lượt luân chuyển cho subscriber đồng thời, không thử lại lượt luân chuyển lỗi. */
  refresh(): Observable<SessionTokens> {
    if (this.loggingOut) return throwError(() => new Error('Đang đăng xuất.'));
    if (this.refreshRequest) return this.refreshRequest;
    const generation = this.identityVersion();
    const revision = this.authenticated() ? this.cookieRevision : this.cookie.revision();
    this.refreshRequest = this.cookie
      .exclusive(() => {
        if (generation !== this.identityVersion())
          return throwError(() => new Error('Phiên đã thay đổi.'));
        if (revision !== this.cookie.revision()) {
          this.clear();
          return throwError(() => new Error('Phiên đã thay đổi.'));
        }
        return this.http
          .post<unknown>(
            `${this.base}/auth/refresh`,
            {},
            { withCredentials: true, timeout: this.timeout },
          )
          .pipe(
            map((payload) => {
              if (generation !== this.identityVersion()) throw new Error('Phiên đã thay đổi.');
              const tokens = decodeTokens(payload);
              const current = accessSessionId(this.token());
              // Phòng trường hợp cookie bị thay bởi client ngoài cơ chế điều phối của Angular.
              if (current && current !== accessSessionId(tokens.accessToken))
                throw new Error('Phiên đã thay đổi.');
              this.cookieRevision = revision;
              return this.install(tokens);
            }),
            catchError((error: unknown) => {
              // Quota từ chối lượt refresh trước khi xác minh hoặc luân chuyển cookie.
              const rateLimited = error instanceof HttpErrorResponse && error.status === 429;
              if (generation === this.identityVersion() && !rateLimited) this.clear();
              return throwError(() => error);
            }),
          );
      })
      .pipe(
        finalize(() => {
          this.refreshRequest = undefined;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.refreshRequest;
  }

  /** Khôi phục phiên khi tải lại trước route guard; lỗi hạ tầng vẫn hiển thị. */
  async restore(): Promise<boolean> {
    const generation = this.identityVersion();
    try {
      await firstValueFrom(this.refresh());
      return true;
    } catch (error) {
      if (!this.authenticated() || generation === this.identityVersion())
        this.startupError.set(!(error instanceof HttpErrorResponse && error.status === 401));
      return false;
    }
  }

  /** Thu hồi quyền server trước khi xóa bộ nhớ; lỗi vẫn hiển thị và có thể thử lại. */
  logout(): Observable<void> {
    return defer(() => {
      if (this.loggingOut) return throwError(() => new Error('Đang đăng xuất.'));
      const rotating = this.refreshRequest;
      if (!this.authenticated() && !rotating) return of(undefined);
      this.loggingOut = true;
      const revision = this.authenticated() ? this.cookieRevision : this.cookie.revision();
      return (
        rotating
          ? rotating.pipe(
              map(() => undefined),
              catchError(() => of(undefined)),
            )
          : of(undefined)
      ).pipe(
        // Luân chuyển cookie hoàn tất trước để đăng xuất thu hồi token thay thế.
        switchMap(() =>
          this.cookie.exclusive(() => {
            if (revision !== this.cookie.revision()) {
              if (this.cookieRevision === revision) this.clear();
              return of(undefined);
            }
            return this.http
              .post<void>(
                `${this.base}/auth/logout`,
                {},
                { withCredentials: true, timeout: this.timeout },
              )
              .pipe(tap(() => this.cookieRevoked()));
          }),
        ),
        finalize(() => {
          this.loggingOut = false;
        }),
      );
    });
  }
}
