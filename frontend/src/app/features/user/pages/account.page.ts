import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeService } from '../../../core/theme/theme.service';
import type { ThemePreference } from '../../../core/http/api.models';
import { ProfileStore } from '../state/profile.store';
import { ActionState } from '../../../shared/ui/action-state';
import { Feedback } from '../../../shared/ui/feedback';
import { Avatar } from '../components/avatar';

@Component({
  imports: [RouterLink, Feedback, Avatar],
  templateUrl: './account.page.html',
})
export class AccountPage implements OnInit {
  readonly store = inject(ProfileStore);
  readonly state = new ActionState();
  readonly theme = inject(ThemeService);
  readonly themes: readonly { value: ThemePreference; label: string }[] = [
    { value: 'light', label: 'Sáng' },
    { value: 'dark', label: 'Tối' },
    { value: 'system', label: 'Theo hệ thống' },
  ];

  /** Làm mới dữ liệu riêng khi vào trang. */
  ngOnInit(): void {
    void this.load();
  }

  /** Hỗ trợ thử lại sau lỗi API tạm thời. */
  async load(): Promise<void> {
    this.store.invalidate();
    await this.state.run(async () => {
      await this.store.load();
    });
  }
}
