import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Avatar } from '../../user/public-api';
import { InboxState } from '../state/inbox.state';
import { ChatRealtime } from '../state/chat-realtime';

@Component({
  selector: 'app-inbox',
  imports: [RouterLink, DatePipe, Avatar],
  templateUrl: './inbox.page.html',
  styleUrl: './inbox.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InboxPage {
  readonly state = inject(InboxState);
  readonly realtime = inject(ChatRealtime);
  readonly selectedId = input('');
  readonly peerProfiles = computed(() => {
    const profiles = new Map<
      string,
      { id: string; displayName: string; avatarUrl: string | null }
    >();
    for (const row of this.state.rows()) {
      const peer = this.state.peer(row);
      if (peer)
        profiles.set(row.id, {
          id: peer.userId,
          displayName: peer.displayName,
          avatarUrl: peer.avatarUrl,
        });
    }
    return profiles;
  });

  /** Avatar chữ cái dự phòng khi chưa xác định được người đối thoại. */
  initials(name: string): string {
    return name
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => [...part][0] ?? '')
      .join('')
      .toLocaleUpperCase('vi');
  }

  /** Chỉ lọc dữ liệu đã tải, không giả lập search endpoint toàn bộ Inbox. */
  search(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.state.search.set(event.target.value);
  }
}
