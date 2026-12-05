import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { io } from 'socket.io-client';
import { Subject, defer, retry, throwError, timer, type Subscription } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import { API_BASE } from '../../../core/http/api.config';

const MAX_RECOVERY_RETRIES = 3;
const MAX_RECOVERY_DELAY_MS = 300_000;

/** Đọc cả hai dạng Retry-After, với khoảng chờ tối thiểu để tránh gửi dồn khi quota chưa mở. */
function recoveryDelay(error: HttpErrorResponse, attempt: number): number {
  const header = error.headers.get('Retry-After')?.trim();
  if (!header) return 1000 * 2 ** (attempt - 1);
  const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isNaN(delay) ? 1000 * 2 ** (attempt - 1) : Math.max(1000, delay);
}

@Injectable({ providedIn: 'root' })
export class ChatRealtime {
  private readonly session = inject(SessionService);
  private readonly document = inject(DOCUMENT);
  private readonly base = inject(API_BASE);
  readonly revision = signal(0);
  readonly connected = signal(false);
  readonly error = signal('');
  readonly notificationRevision = signal(0);
  private readonly conversationEvents = new Subject<string | null>();
  readonly conversationChanges = this.conversationEvents.asObservable();
  private readonly notificationEvents = new Subject<string | null>();
  readonly notifications = this.notificationEvents.asObservable();
  private socket?: ReturnType<typeof io>;

  /** Vòng đời socket gắn credential hiện tại; phản hồi tài khoản cũ không tác động UI mới. */
  constructor() {
    let recoveryVersion: number | undefined;
    effect((onCleanup) => {
      const token = this.session.token();
      const active = this.session.active();
      const version = this.session.identityVersion();
      this.connected.set(false);
      this.error.set('');
      if (!token || !active) return;
      const origin = new URL(this.base, this.document.baseURI).origin;
      const socket = io(`${origin}/chat`, {
        auth: { token },
        transports: ['websocket'],
        reconnection: true,
        timeout: 10000,
      });
      this.socket = socket;
      let recovery: Subscription | undefined;
      /** Chỉ xử lý thông báo còn thuộc phiên và token đã mở socket. */
      const current = () =>
        this.session.identityVersion() === version &&
        this.session.token() === token &&
        this.session.active();
      /** Chia sẻ một lượt phục hồi cho mỗi phiên bị mất kết nối và chỉ lặp HTTP bị quota từ chối. */
      const recover = () => {
        // Token mới mở socket mới, nhưng chỉ kết nối thành công mới kết thúc lượt phục hồi.
        if (recoveryVersion === version) return;
        recoveryVersion = version;
        recovery = defer(() => (current() ? this.session.refresh() : throwError(() => null)))
          .pipe(
            retry({
              count: MAX_RECOVERY_RETRIES,
              delay: (error: unknown, attempt) => {
                if (!current() || !(error instanceof HttpErrorResponse) || error.status !== 429)
                  return throwError(() => error);
                const delay = recoveryDelay(error, attempt);
                if (delay > MAX_RECOVERY_DELAY_MS) return throwError(() => error);
                this.error.set('Chat đang chờ kết nối lại.');
                return timer(delay);
              },
            }),
          )
          .subscribe({
            next: () => {
              // JWT có thể giống hệt khi xoay trong cùng giây. Khi đó effect sẽ không mở socket mới.
              if (current()) socket.connect();
            },
            error: () => {
              if (current()) this.error.set('Chưa kết nối được Chat. Bạn có thể tải lại nội dung.');
            },
          });
      };
      socket.on('connect', () => {
        if (!current()) return;
        recoveryVersion = undefined;
        recovery?.unsubscribe();
        recovery = undefined;
        this.connected.set(true);
        this.error.set('');
        this.revision.update((value) => value + 1);
        this.conversationEvents.next(null);
        this.notificationRevision.update((value) => value + 1);
      });
      socket.on('chat.changed', (value: unknown) => {
        if (!current() || typeof value !== 'object' || value === null) return;
        const id: unknown = Object.getOwnPropertyDescriptor(value, 'conversationId')?.value;
        if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return;
        this.revision.update((value) => value + 1);
        this.conversationEvents.next(id);
      });
      socket.on('notification.changed', (value: unknown) => {
        if (!current() || typeof value !== 'object' || value === null) return;
        const id = Object.getOwnPropertyDescriptor(value, 'notificationId')?.value;
        if (id === null || (typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)))
          this.notificationEvents.next(id);
      });
      socket.on('disconnect', (reason) => {
        if (!current()) return;
        this.connected.set(false);
        this.error.set('Đã ngắt kết nối. Đang thử kết nối lại…');
        if (reason === 'io server disconnect') recover();
      });
      socket.on('connect_error', (error: Error) => {
        if (!current()) return;
        this.error.set('Chưa kết nối được Chat. Bạn có thể tải lại nội dung.');
        if (error.message === 'UNAUTHENTICATED') recover();
      });
      onCleanup(() => {
        recovery?.unsubscribe();
        if (this.socket === socket) this.socket = undefined;
        socket.removeAllListeners();
        socket.disconnect();
      });
    });
  }

  /** Heartbeat chỉ khi tab Conversation visible; leave/disconnect và TTL thu hồi presence. */
  watchConversation(conversationId: string): () => void {
    const socket = this.socket;
    const document = this.document;
    /** Server tự kiểm tra phiên và membership từng heartbeat. */
    const heartbeat = () => {
      if (socket?.connected)
        socket.emit(
          'conversation.view',
          { conversationId, viewing: document.visibilityState === 'visible' },
          () => {},
        );
    };
    heartbeat();
    const timer = setInterval(heartbeat, 10000);
    document.addEventListener('visibilitychange', heartbeat);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', heartbeat);
      if (socket?.connected)
        socket.emit('conversation.view', { conversationId, viewing: false }, () => {});
    };
  }
}
