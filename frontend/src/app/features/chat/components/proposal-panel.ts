import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import type { ChatListing } from '../models/chat.models';

@Component({
  selector: 'app-proposal-panel',
  imports: [ReactiveFormsModule],
  templateUrl: './proposal-panel.html',
  styleUrl: './proposal-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProposalPanel {
  readonly listing = input.required<ChatListing>();
  readonly priceControl = input.required<FormControl<string>>();
  readonly busy = input(false);
  readonly prepare = output<boolean>();

  /** Phát ý định gửi card; trang cha vẫn sở hữu validation và bản nháp giá. */
  submit(negotiated: boolean): void {
    this.prepare.emit(negotiated);
  }
}
