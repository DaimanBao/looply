import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timer } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';
import { apiError } from '../../../core/http/api-error';
import type { Province } from '../../../core/http/api.models';
import { UserApi } from '../../user/public-api';
import { ListingApi } from '../data-access/listing.api';
import { InfiniteScroll } from '../components/infinite-scroll';
import { ListingCard } from '../components/listing-card';
import { discoveryQuery, type DiscoveryFilters } from '../models/discovery-query';
import type { ListingSuggestion } from '../models/listing.models';
import { DiscoveryStore } from '../state/discovery.store';

@Component({
  imports: [ReactiveFormsModule, RouterLink, ListingCard, InfiniteScroll],
  providers: [DiscoveryStore],
  templateUrl: './discovery.page.html',
  styleUrl: './discovery.page.scss',
})
export class DiscoveryPage {
  private readonly api = inject(ListingApi);
  private readonly users = inject(UserApi);
  private readonly session = inject(SessionService);
  readonly store = inject(DiscoveryStore);
  readonly tab = signal<DiscoveryFilters['tab']>('national');
  readonly provinces = signal<Province[]>([]);
  readonly provinceError = signal('');
  readonly provinceLoading = signal(false);
  readonly validation = signal('');
  readonly suggestions = signal<ListingSuggestion[]>([]);
  readonly suggestionsOpen = signal(false);
  readonly suggestionError = signal('');
  readonly suggesting = signal(false);
  readonly waiting = signal(true);
  private readonly searchContainer = viewChild<ElementRef<HTMLElement>>('searchContainer');
  readonly form = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    type: new FormControl<DiscoveryFilters['type']>('', { nonNullable: true }),
    rentalUnit: new FormControl<DiscoveryFilters['rentalUnit']>('', { nonNullable: true }),
    provinceCode: new FormControl('', { nonNullable: true }),
    minPrice: new FormControl('', { nonNullable: true }),
    maxPrice: new FormControl('', { nonNullable: true }),
    postedWithin: new FormControl<DiscoveryFilters['postedWithin']>('ALL', { nonNullable: true }),
    sort: new FormControl<DiscoveryFilters['sort']>('RANDOM', { nonNullable: true }),
  });
  readonly values = signal(this.form.getRawValue());
  readonly comparablePrice = computed(
    () =>
      this.values().type === 'SALE' ||
      (this.values().type === 'RENT' && !!this.values().rentalUnit),
  );
  private suggestionRequest?: Subscription;
  private queryTimer?: Subscription;
  private catalogRevision = 0;

  /** Xóa dữ liệu cũ ngay và gộp thay đổi đầu vào; đổi danh tính vô hiệu hóa cursor gắn người xem. */
  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.filtersChanged());
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => {
      this.queryTimer?.unsubscribe();
      this.suggestionRequest?.unsubscribe();
      this.catalogRevision++;
    });
    let identity = -1;
    effect(() => {
      this.session.token();
      const next = this.session.identityVersion();
      if (next === identity) return;
      identity = next;
      untracked(() => {
        this.suggestionsOpen.set(false);
        this.refresh();
      });
    });
    void this.loadProvinces();
  }

  /** Mở lại gợi ý khi focus ô tìm kiếm nếu từ khóa và danh sách vẫn còn. */
  openSuggestions(): void {
    if (this.form.controls.q.value.trim() && this.suggestions().length > 0)
      this.suggestionsOpen.set(true);
  }

  closeSuggestions(): void {
    this.suggestionsOpen.set(false);
  }

  /** Click ra ngoài ô tìm kiếm/dropdown thì đóng gợi ý. */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target;
    const container = this.searchContainer()?.nativeElement;
    if (!container || !(target instanceof Node) || container.contains(target)) return;
    this.suggestionsOpen.set(false);
  }

  /** Nạp danh mục server chung; lỗi không chặn khám phá toàn quốc. */
  async loadProvinces(): Promise<void> {
    const revision = ++this.catalogRevision;
    this.provinceLoading.set(true);
    this.provinceError.set('');
    try {
      const provinces = await this.users.provinces();
      if (revision === this.catalogRevision) this.provinces.set(provinces);
    } catch (error) {
      if (revision === this.catalogRevision) this.provinceError.set(apiError(error));
    } finally {
      if (revision === this.catalogRevision) this.provinceLoading.set(false);
    }
  }

  /** Bắt đầu mỗi tab với thứ tự mặc định riêng, không giữ phân trang trước. */
  selectTab(tab: DiscoveryFilters['tab']): void {
    if (tab === this.tab()) return;
    this.tab.set(tab);
    this.form.controls.sort.setValue(
      tab === 'national' && !this.form.controls.q.value.trim() ? 'RANDOM' : 'NEWEST',
      { emitEvent: false },
    );
    this.filtersChanged();
  }

  /** Xóa trường tiền khi loại/đơn vị được chọn làm so sánh không hợp lệ. */
  private filtersChanged(): void {
    const values = this.form.getRawValue();
    const queryChanged = values.q !== this.values().q;
    if (values.sort === 'RANDOM' && values.q.trim())
      this.form.controls.sort.setValue('NEWEST', { emitEvent: false });
    if (values.type !== 'RENT') this.form.controls.rentalUnit.setValue('', { emitEvent: false });
    if (values.type !== 'SALE' && !(values.type === 'RENT' && values.rentalUnit)) {
      this.form.patchValue(
        {
          minPrice: '',
          maxPrice: '',
          ...(values.sort.startsWith('PRICE_') ? { sort: 'NEWEST' as const } : {}),
        },
        { emitEvent: false },
      );
    }
    this.values.set(this.form.getRawValue());
    if (queryChanged) this.suggestionsOpen.set(!!values.q.trim());
    this.refresh();
  }

  /** Vô hiệu hóa response danh sách/gợi ý đang chạy trước khi bắt đầu debounce 300 ms. */
  private refresh(): void {
    this.queryTimer?.unsubscribe();
    this.suggestionRequest?.unsubscribe();
    this.suggestions.set([]);
    this.suggestionError.set('');
    this.suggesting.set(false);
    this.store.reset(null);
    const filters = { ...this.form.getRawValue(), tab: this.tab() };
    const result = discoveryQuery(filters);
    this.validation.set(result.error);
    this.waiting.set(result.query !== null);
    // Gợi ý tiêu đề độc lập với ràng buộc tỉnh và giá.
    const validTitle = !filters.q.includes('\u0000') && [...filters.q].length <= 150;
    this.queryTimer = timer(300).subscribe(() => {
      this.waiting.set(false);
      this.store.reset(result.query);
      if (validTitle && filters.q.trim()) {
        this.suggesting.set(true);
        this.suggestionRequest = this.api.suggestions(filters.q).subscribe({
          next: (suggestions) => {
            this.suggestions.set(suggestions);
            this.suggesting.set(false);
            if (!suggestions.length) this.suggestionsOpen.set(false);
          },
          error: (error: unknown) => {
            this.suggestionError.set(apiError(error));
            this.suggesting.set(false);
            this.suggestionsOpen.set(false);
          },
        });
      }
    });
  }
}
