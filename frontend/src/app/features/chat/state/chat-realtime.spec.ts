import { HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, type Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { io } from 'socket.io-client';
import { vi } from 'vitest';
import { SessionService } from '../../../core/auth/session.service';
import { API_BASE } from '../../../core/http/api.config';
import { ConversationPage } from '../pages/conversation.page';
import type { ChatConversation } from '../models/chat.models';
import { ChatRealtime } from './chat-realtime';
import { ConversationState } from './conversation.state';
import { InboxState } from './inbox.state';

vi.mock('socket.io-client', () => ({ io: vi.fn() }));

const openId = 'dcfe86c5-6fb6-43fb-8f9b-b10847352f81';
const otherId = 'dcfe86c5-6fb6-43fb-8f9b-b10847352f82';

/** Phát đúng callback Socket.IO để kiểm tra vòng đời kết nối mà không đợi mạng. */
function setup(conversation?: {
  load: () => Promise<void>;
  row?: Signal<Partial<ChatConversation> | null>;
  reveal?: (row: ChatConversation) => void;
}) {
  const sockets: Map<string, (payload?: unknown) => void>[] = [];
  const reconnect = vi.fn();
  vi.mocked(io).mockImplementation(() => {
    const events = new Map<string, (payload?: unknown) => void>();
    sockets.push(events);
    return {
      on: (name: string, callback: (payload?: unknown) => void) => events.set(name, callback),
      connect: reconnect,
      removeAllListeners: () => events.clear(),
      disconnect: vi.fn(),
    } as unknown as ReturnType<typeof io>;
  });
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: API_BASE, useValue: '/api' },
    ],
  });
  if (conversation)
    TestBed.overrideComponent(ConversationPage, {
      set: {
        template: '',
        providers: [
          {
            provide: ConversationState,
            useValue: { load: conversation.load, conversation: conversation.row ?? signal(null) },
          },
          { provide: InboxState, useValue: { reveal: conversation.reveal } },
          {
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap({ conversationId: openId })),
              queryParamMap: of(convertToParamMap({})),
            },
          },
        ],
      },
    });
  const session = TestBed.inject(SessionService);
  session.accept({ accessToken: 'original', expiresIn: 900, status: 'ACTIVE' });
  const http = TestBed.inject(HttpTestingController);
  const realtime = TestBed.inject(ChatRealtime);
  TestBed.tick();
  return { sockets, session, http, realtime, reconnect };
}

/** Mô phỏng quota từ chối trước khi backend xoay cookie. */
function rateLimit(http: HttpTestingController, delay: string) {
  http.expectOne('/api/auth/refresh').flush(null, {
    status: 429,
    statusText: 'Too Many Requests',
    headers: new HttpHeaders({ 'Retry-After': delay }),
  });
}

describe('Chat socket recovery', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each(['connect_error', 'disconnect'])(
    'waits for Retry-After and resynchronizes after %s',
    (event) => {
      const { sockets, session, http, realtime } = setup();
      const reason =
        event === 'connect_error' ? new Error('UNAUTHENTICATED') : 'io server disconnect';
      sockets[0].get(event)?.(reason);
      sockets[0].get(event)?.(reason);
      rateLimit(http, '4');
      expect(session.authenticated()).toBe(true);
      vi.advanceTimersByTime(3999);
      http.expectNone('/api/auth/refresh');
      vi.advanceTimersByTime(1);
      http
        .expectOne('/api/auth/refresh')
        .flush({ accessToken: 'rotated', expiresIn: 900, status: 'ACTIVE' });
      TestBed.tick();
      sockets[1].get('connect')?.();
      expect(realtime.connected()).toBe(true);
      expect(realtime.revision()).toBe(1);
      expect(realtime.notificationRevision()).toBe(1);
    },
  );

  it.each(['logout', 'switch', 'revoked'])(
    'stops recovery when the session changes through %s',
    (scenario) => {
      const { sockets, session, http, realtime } = setup();
      sockets[0].get('connect_error')?.(new Error('UNAUTHENTICATED'));
      rateLimit(http, '1');
      if (scenario === 'revoked') {
        vi.advanceTimersByTime(1000);
        http
          .expectOne('/api/auth/refresh')
          .flush(null, { status: 401, statusText: 'Unauthorized' });
      } else if (scenario === 'logout') {
        session.logout().subscribe();
        http.expectOne('/api/auth/logout').flush(null);
      } else {
        session.accept({ accessToken: 'different-account', expiresIn: 900, status: 'ACTIVE' });
      }
      TestBed.tick();
      vi.advanceTimersByTime(10000);
      http.expectNone('/api/auth/refresh');
      expect(session.authenticated()).toBe(scenario === 'switch');
      expect(realtime.error()).toBe('');
    },
  );

  it('bounds repeated quota failures even if the socket reports another failure', () => {
    const { sockets, session, http, realtime } = setup();
    const fail = sockets[0].get('connect_error');
    fail?.(new Error('UNAUTHENTICATED'));
    for (let retry = 0; retry < 3; retry++) {
      rateLimit(http, '1');
      vi.advanceTimersByTime(1000);
    }
    rateLimit(http, '1');
    fail?.(new Error('UNAUTHENTICATED'));
    vi.advanceTimersByTime(10000);
    http.expectNone('/api/auth/refresh');
    expect(session.authenticated()).toBe(true);
    expect(realtime.error()).toContain('Chat');
  });

  it('uses an HTTP-date Retry-After and reopens after refresh returns the same JWT', () => {
    const { sockets, http, reconnect } = setup();
    vi.setSystemTime(new Date('2026-11-27T12:00:00Z'));
    sockets[0].get('disconnect')?.('io server disconnect');
    rateLimit(http, 'Fri, 27 Nov 2026 12:00:03 GMT');
    vi.advanceTimersByTime(2999);
    http.expectNone('/api/auth/refresh');
    vi.advanceTimersByTime(1);
    http
      .expectOne('/api/auth/refresh')
      .flush({ accessToken: 'original', expiresIn: 900, status: 'ACTIVE' });
    expect(reconnect).toHaveBeenCalledOnce();
  });

  it('does not restart recovery for a new token until Socket.IO connects', () => {
    const { sockets, http } = setup();
    const failure = new Error('UNAUTHENTICATED');
    sockets[0].get('connect_error')?.(failure);
    http
      .expectOne('/api/auth/refresh')
      .flush({ accessToken: 'rotated', expiresIn: 900, status: 'ACTIVE' });
    TestBed.tick();
    sockets[1].get('connect_error')?.(failure);
    http.expectNone('/api/auth/refresh');

    sockets[1].get('connect')?.();
    sockets[1].get('disconnect')?.('io server disconnect');
    http
      .expectOne('/api/auth/refresh')
      .flush({ accessToken: 'recovered', expiresIn: 900, status: 'ACTIVE' });
  });
});

describe('Conversation real-time invalidations', () => {
  it('refreshes the open conversation once for a burst ending in another conversation', () => {
    const load = vi.fn().mockResolvedValue(undefined);
    const { sockets, realtime } = setup({ load });
    const fixture = TestBed.createComponent(ConversationPage);
    fixture.detectChanges();
    const draft = fixture.componentInstance.form.controls.content;
    draft.setValue('Bản nháp đang viết');
    expect(load).toHaveBeenCalledExactlyOnceWith(openId);
    load.mockClear();
    const changed = sockets[0].get('chat.changed');
    changed?.({ conversationId: openId });
    changed?.({ conversationId: openId });
    changed?.({ conversationId: otherId });
    fixture.detectChanges();
    expect(load).toHaveBeenCalledExactlyOnceWith(openId);
    expect(draft.value).toBe('Bản nháp đang viết');
    expect(realtime.revision()).toBe(3);
    load.mockClear();
    changed?.({ conversationId: otherId });
    fixture.detectChanges();
    expect(load).not.toHaveBeenCalled();
  });

  it('resynchronizes on reconnect and drops an old socket callback after account change', () => {
    const load = vi.fn().mockResolvedValue(undefined);
    const { sockets, session, realtime } = setup({ load });
    const fixture = TestBed.createComponent(ConversationPage);
    fixture.detectChanges();
    const changed = sockets[0].get('chat.changed');
    load.mockClear();
    sockets[0].get('connect')?.();
    changed?.({ conversationId: otherId });
    fixture.detectChanges();
    expect(load).toHaveBeenCalledExactlyOnceWith(openId);

    const revision = realtime.revision();
    session.accept({ accessToken: 'second-owner', expiresIn: 900, status: 'ACTIVE' });
    changed?.({ conversationId: openId });
    expect(realtime.revision()).toBe(revision);
    fixture.detectChanges();
    load.mockClear();
    changed?.({ conversationId: openId });
    fixture.detectChanges();
    expect(load).not.toHaveBeenCalled();
  });

  it('does not reveal the initial Inbox group again on an incoming change', async () => {
    const load = vi.fn().mockResolvedValue(undefined);
    const reveal = vi.fn();
    const row = signal({ id: openId, type: 'LISTING' } as const);
    const { sockets } = setup({ load, reveal, row });
    const fixture = TestBed.createComponent(ConversationPage);
    fixture.detectChanges();
    await Promise.resolve();
    expect(reveal).toHaveBeenCalledExactlyOnceWith(row());
    sockets[0].get('chat.changed')?.({ conversationId: openId });
    fixture.detectChanges();
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(2);
    expect(reveal).toHaveBeenCalledTimes(1);
  });
});
