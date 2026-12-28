import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SessionService } from '../../../core/auth/session.service';
import { PublicConfigService } from '../../../core/config/public-config.service';
import { ReactiveFormsModule } from '@angular/forms';
import { MediaDraft } from '../../media/public-api';
import { ListingMedia } from '../components/listing-media';
import { ListingEditor } from '../state/listing-editor';

interface ConfirmationPrompt {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
}

@Component({
  imports: [ReactiveFormsModule, RouterLink, ListingMedia],
  providers: [MediaDraft, ListingEditor],
  templateUrl: './editor.page.html',
  styleUrl: './editor.page.scss',
})
export class EditorPage implements OnDestroy {
  readonly editor = inject(ListingEditor);
  readonly media = this.editor.media;
  readonly limits = inject(PublicConfigService).config;
  readonly confirmation = signal<ConfirmationPrompt | null>(null);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('confirmDialog');
  private pendingConfirmation: ((confirmed: boolean) => void) | null = null;
  private done = false;
  private readonly identity = computed(() => {
    this.session.token();
    return this.session.identityVersion();
  });

  /** Nạp editor khi route hoặc danh tính đổi, không giữ dữ liệu của chủ trước. */
  constructor() {
    effect(() => {
      this.identity();
      const id = this.params()?.get('listingId') ?? null;
      untracked(() => {
        if (!this.session.active()) this.editor.clear();
        else void this.editor.load(id);
      });
    });
    afterRenderEffect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) return;
      if (this.confirmation() && !dialog.open) dialog.showModal();
      else if (!this.confirmation() && dialog.open) dialog.close();
    });
  }

  /** Chuyển FileList sang bản nháp và cho phép chọn lại cùng tệp sau khi bỏ. */
  files(event: Event): void {
    if (this.editor.busy()) return;
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    this.media.add(Array.from(input.files ?? []));
    input.value = '';
  }

  /** Chuyển thời lượng browser đọc được cho validator sơ bộ của Media. */
  videoMetadata(key: number, event: Event): void {
    if (event.target instanceof HTMLVideoElement)
      this.media.validateDuration(key, event.target.duration);
  }

  /** Lấy metadata đã lưu để tái sử dụng delivery component có xác thực. */
  attached(id: string | null) {
    return this.editor.listing()?.media.find((asset) => asset.id === id);
  }

  /** Xác nhận tác động Conversation trước khi lưu và rời editor sau thành công. */
  async save(): Promise<void> {
    const hasConversations = !!this.editor.listing()?.hasConversations;
    const confirmed =
      !hasConversations ||
      (await this.confirmAction({
        title: 'Lưu thay đổi?',
        message:
          'Bài đã có hội thoại. Bạn xác nhận lưu thay đổi ảnh hưởng đến các hội thoại liên quan?',
        confirmLabel: 'Xác nhận lưu',
      }));
    if (confirmed && (await this.editor.save(confirmed))) await this.finish();
  }

  /** Nêu rõ trạng thái chỉ áp dụng cho dữ liệu đã lưu; yêu cầu xác nhận mở lại giao dịch cũ. */
  async visibility(): Promise<void> {
    const listing = this.editor.listing();
    if (!listing) return;
    const question =
      listing.status === 'HIDDEN'
        ? 'Hiện lại bài? Lịch sử giao dịch được giữ nguyên; đề xuất đang chờ có thể tiếp tục được xử lý.'
        : 'Ẩn bài đăng và tạm dừng chấp nhận đề xuất đang chờ?';
    await this.editor.visibility(
      await this.confirmAction({
        title: listing.status === 'HIDDEN' ? 'Hiện lại bài đăng?' : 'Ẩn bài đăng?',
        message: question,
        confirmLabel: listing.status === 'HIDDEN' ? 'Hiện lại bài' : 'Ẩn bài',
      }),
    );
  }

  /** Không cho xóa mềm nếu người dùng hủy hộp xác nhận. */
  async remove(): Promise<void> {
    if (!this.editor.listing()) return;
    const confirmed = await this.confirmAction({
      title: 'Xóa bài đăng?',
      message: 'Bạn không thể tự khôi phục bài đã xóa.',
      confirmLabel: 'Xóa bài đăng',
      danger: true,
    });
    if (await this.editor.remove(confirmed)) await this.finish();
  }

  /** Reload có xác nhận bỏ bản nháp, không cập nhật version âm thầm dưới nội dung cũ. */
  async reload(): Promise<void> {
    if (this.editor.busy()) return;
    if (
      await this.confirmAction({
        title: 'Tải lại dữ liệu?',
        message: 'Tải lại sẽ bỏ thay đổi chưa lưu. Tiếp tục?',
        confirmLabel: 'Tải lại',
      })
    )
      void this.editor.load(this.params()?.get('listingId') ?? null);
  }

  /** Guard ngăn rời trang trong commit và xác nhận bỏ bản nháp/upload đang chạy. */
  canLeave(): boolean | Promise<boolean> {
    if (this.done || !this.session.active()) return true;
    if (this.editor.busy()) return false;
    if (!(this.editor.form.dirty || this.media.dirty())) return true;
    return this.confirmAction({
      title: 'Bỏ thay đổi?',
      message: 'Bỏ các thay đổi và media chưa lưu?',
      confirmLabel: 'Rời trang',
      danger: true,
    });
  }

  /** Cảnh báo native khi đóng tab giữa lúc nhập liệu hoặc đang commit. */
  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (!this.done && (this.editor.busy() || this.editor.form.dirty || this.media.dirty()))
      event.preventDefault();
  }

  /** Đóng dialog custom và trả kết quả cho hành động đang chờ. */
  resolveConfirmation(confirmed: boolean): void {
    const resolve = this.pendingConfirmation;
    this.pendingConfirmation = null;
    this.confirmation.set(null);
    resolve?.(confirmed);
  }

  ngOnDestroy(): void {
    this.pendingConfirmation?.(false);
    this.pendingConfirmation = null;
  }

  /** Hiển thị xác nhận custom thay cho window.confirm. */
  private confirmAction(prompt: ConfirmationPrompt): Promise<boolean> {
    this.pendingConfirmation?.(false);
    this.confirmation.set(prompt);
    return new Promise<boolean>((resolve) => {
      this.pendingConfirmation = resolve;
    });
  }

  /** Chỉ bỏ guard bản nháp sau khi server xác nhận mutation thành công. */
  private async finish(): Promise<void> {
    this.done = true;
    await this.router.navigate(['/account/listings'], { queryParams: { saved: '1' } });
  }
}
