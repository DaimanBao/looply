import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { SessionService } from '../../../core/auth/session.service';
import { ChatRealtime } from '../../chat/public-api';
import { NotificationApi } from '../data-access/notification.api';
import { NotificationState } from './notification.state';
import type { NotificationItem, NotificationPage } from '../models/notification.models';

const id = '6cdd4946-be64-4dd0-a6c7-31125305c975';
const item: NotificationItem = {
  id,
  type: 'MESSAGE',
  conversationId: id,
  listingId: null,
  proposalId: null,
  latestMessageId: id,
  lastEventId: id,
  isRead: false,
  createdAt: '2026-11-20T00:00:00Z',
  updatedAt: '2026-11-20T00:00:00Z',
};
const page: NotificationPage = {
  data: [item],
  pagination: { nextCursor: null },
  asOf: item.createdAt,
};

/** Điều khiển phản hồi để tái hiện race thay vì dùng sleep. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('NotificationState', () => {
  let state: NotificationState;
  let identity: number;
  let token: ReturnType<typeof signal<string | null>>;
  let active: ReturnType<typeof signal<boolean>>;
  let reconnect: ReturnType<typeof signal<number>>;
  let changes: Subject<string | null>;
  let api: {
    list: ReturnType<typeof vi.fn>;
    count: ReturnType<typeof vi.fn>;
    read: ReturnType<typeof vi.fn>;
    readAll: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
    removeAll: ReturnType<typeof vi.fn>;
    target: ReturnType<typeof vi.fn>;
  };
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    identity = 1;
    token = signal<string | null>('one');
    active = signal(true);
    reconnect = signal(0);
    changes = new Subject();
    api = {
      list: vi.fn().mockResolvedValue(page),
      count: vi.fn().mockResolvedValue(1),
      read: vi.fn().mockResolvedValue(undefined),
      readAll: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn().mockResolvedValue(undefined),
      removeAll: vi.fn().mockResolvedValue(undefined),
      target: vi.fn().mockResolvedValue({ conversationId: id, messageId: id }),
    };
    navigate = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: { token, active, identityVersion: () => identity } },
        {
          provide: ChatRealtime,
          useValue: { notificationRevision: reconnect, notifications: changes.asObservable() },
        },
        { provide: NotificationApi, useValue: api },
        { provide: Router, useValue: { navigate } },
      ],
    });
    state = TestBed.inject(NotificationState);
    TestBed.tick();
    await state.refresh();
    vi.clearAllMocks();
  });

  it('coalesces a burst and reconnect during an in-flight sync, then reads the latest count', async () => {
    const first = deferred<NotificationPage>();
    api.list.mockReturnValueOnce(first.promise);
    const pending = state.refresh();
    for (let index = 0; index < 8; index++) changes.next(id);
    reconnect.update((value) => value + 1);
    TestBed.tick();
    expect([api.list.mock.calls.length, api.count.mock.calls.length]).toEqual([1, 1]);
    api.count.mockResolvedValue(2);
    first.resolve(page);
    await pending;
    expect([api.list.mock.calls.length, api.count.mock.calls.length]).toEqual([2, 2]);
    expect(state.count()).toBe(2);
    expect(state.loading()).toBe(false);
  });

  it('rejects old account responses and clears private state on logout', async () => {
    const old = deferred<NotificationPage>();
    api.list.mockReturnValueOnce(old.promise);
    const pending = state.refresh();
    identity++;
    token.set('two');
    api.list.mockResolvedValue({ ...page, data: [] });
    api.count.mockResolvedValue(0);
    TestBed.tick();
    await state.refresh();
    old.resolve(page);
    await pending;
    expect(state.items()).toEqual([]);
    expect(state.count()).toBe(0);
    const beforeLogout = deferred<NotificationPage>();
    api.list.mockReturnValueOnce(beforeLogout.promise);
    const leaving = state.refresh();
    changes.next(id);
    const requests = api.list.mock.calls.length;
    token.set(null);
    active.set(false);
    identity++;
    TestBed.tick();
    beforeLogout.resolve(page);
    await leaving;
    expect(state.items()).toEqual([]);
    expect(state.count()).toBe(0);
    expect(state.toast()).toBeNull();
    expect(api.list).toHaveBeenCalledTimes(requests);
  });

  it('waits for the other response after a failure before retrying on invalidation', async () => {
    const count = deferred<number>();
    api.count.mockReturnValueOnce(count.promise).mockResolvedValue(3);
    api.list.mockRejectedValueOnce(new Error('Unavailable'));
    const pending = state.refresh();
    await Promise.resolve();
    changes.next(null);
    expect(api.count).toHaveBeenCalledTimes(1);
    expect(state.loading()).toBe(true);
    count.resolve(9);
    await pending;
    expect(api.count).toHaveBeenCalledTimes(2);
    expect(state.error()).toBe('');
    expect(state.count()).toBe(3);
  });

  it('discards a pre-mutation snapshot and commits a fresh count and boundary after mark-all', async () => {
    const stale = deferred<NotificationPage>();
    const updated = deferred<NotificationPage>();
    const followUp = deferred<void>();
    api.list.mockReturnValueOnce(stale.promise).mockImplementationOnce(() => {
      followUp.resolve();
      return updated.promise;
    });
    api.count.mockResolvedValueOnce(8).mockResolvedValue(0);
    const pending = state.refresh();
    const marked = state.readAll();
    await Promise.resolve();
    changes.next(null);
    stale.resolve({ ...page, data: [] });
    await followUp.promise;
    expect(state.items()).toEqual([item]);
    expect(state.count()).toBe(1);
    const asOf = '2026-11-20T00:00:01Z';
    updated.resolve({ ...page, asOf, data: [{ ...item, isRead: true }] });
    await Promise.all([pending, marked]);
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(api.readAll).toHaveBeenCalledWith(page.asOf);
    expect(state.items()).toEqual([{ ...item, isRead: true }]);
    expect(state.count()).toBe(0);
    await state.readAll();
    expect(api.readAll).toHaveBeenLastCalledWith(asOf);
  });

  it('drops older pagination after an invalidation refresh and deduplicates repeated rows', async () => {
    api.list.mockResolvedValueOnce({ ...page, pagination: { nextCursor: 'cursor' } });
    await state.refresh();
    const old = deferred<NotificationPage>();
    api.list.mockReturnValueOnce(old.promise);
    const pending = state.more();
    await state.refresh();
    old.resolve({ ...page, data: [{ ...item, id: '6cdd4946-be64-4dd0-a6c7-31125305c976' }] });
    await pending;
    expect(state.items()).toEqual([item]);
    expect(state.loadingMore()).toBe(false);
  });

  it('prevents duplicate mutations and sends the captured event boundary', async () => {
    const wait = deferred<void>();
    api.read.mockReturnValueOnce(wait.promise);
    const first = state.read(item);
    await state.read(item);
    expect(api.read).toHaveBeenCalledTimes(1);
    expect(api.read).toHaveBeenCalledWith(item);
    wait.resolve();
    await first;
    expect(state.busy()).toBe(false);
    await state.readAll();
    expect(api.readAll).toHaveBeenCalledWith(page.asOf);
  });

  it('removes all notifications and refreshes list and unread count', async () => {
    api.list.mockResolvedValueOnce({ ...page, data: [] });
    api.count.mockResolvedValueOnce(0);
    await state.removeAll();
    expect(api.removeAll).toHaveBeenCalledTimes(1);
    expect(state.items()).toEqual([]);
    expect(state.count()).toBe(0);
    expect(state.busy()).toBe(false);
  });

  it('never reads or navigates using a target response belonging to an old account', async () => {
    const wait = deferred<{ conversationId: string; messageId: string | null }>();
    api.target.mockReturnValueOnce(wait.promise);
    const pending = state.open(item);
    identity++;
    token.set('two');
    wait.resolve({ conversationId: id, messageId: id });
    await pending;
    expect(api.read).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('closes toast without marking read and does not toast read/delete invalidations', async () => {
    changes.next(id);
    expect(state.toast()).toBe(id);
    state.dismissToast();
    expect(api.read).not.toHaveBeenCalled();
    expect(api.remove).not.toHaveBeenCalled();
    changes.next(null);
    expect(state.toast()).toBeNull();
    await state.refresh();
  });

  it('keeps unavailable targets on the notification page and reports an error', async () => {
    api.target.mockRejectedValueOnce(new Error('Unavailable'));
    await state.open(item);
    expect(state.error()).not.toBe('');
    expect(navigate).not.toHaveBeenCalled();
    expect(api.read).not.toHaveBeenCalled();
  });

  it('refreshes a stale grouped notification and explains the read conflict', async () => {
    api.read.mockRejectedValueOnce(new HttpErrorResponse({ status: 409 }));
    await state.read(item);
    expect(api.list).toHaveBeenCalled();
    expect(state.error()).toContain('hoạt động mới');
  });

  it('opens authorized conversation and card only after successful mark-read', async () => {
    await state.open(item);
    expect(api.read).toHaveBeenCalledWith(item);
    expect(navigate).toHaveBeenCalledWith(['/chat', id], { queryParams: { messageId: id } });
  });
});
