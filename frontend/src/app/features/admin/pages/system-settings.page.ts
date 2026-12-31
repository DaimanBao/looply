import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
  type AbstractControl,
  type ValidationErrors,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PublicConfigService } from '../../../core/config/public-config.service';
import {
  DEFAULT_PUBLIC_CONFIG,
  type AdminSystemSettings,
  type PublicConfig,
  type SystemSettingEntry,
} from '../../../core/http/api.models';
import { ActionState } from '../../../shared/ui/action-state';
import { Feedback } from '../../../shared/ui/feedback';
import { AdminSystemSettingsApi } from '../data-access/system-settings.api';

type LimitKey = keyof PublicConfig;
type LimitField = {
  key: LimitKey;
  settingKey: string;
  label: string;
  description: string;
  unit: string;
  min: number;
  max: number;
};

const fieldConfig: Record<LimitKey, LimitField> = {
  maxImages: {
    key: 'maxImages',
    settingKey: 'listing.max_images',
    label: 'Số ảnh tối đa',
    description: 'Số ảnh tối đa trong một tin đăng.',
    unit: 'ảnh',
    min: 1,
    max: 20,
  },
  maxVideos: {
    key: 'maxVideos',
    settingKey: 'listing.max_videos',
    label: 'Số video tối đa',
    description: 'Số video tối đa trong một tin đăng (0 nghĩa là không cho phép video).',
    unit: 'video',
    min: 0,
    max: 10,
  },
  maxImageSizeMb: {
    key: 'maxImageSizeMb',
    settingKey: 'listing.max_image_size_mb',
    label: 'Dung lượng ảnh tối đa',
    description: 'Dung lượng tối đa của mỗi ảnh tải lên.',
    unit: 'MB',
    min: 1,
    max: 500,
  },
  maxVideoSizeMb: {
    key: 'maxVideoSizeMb',
    settingKey: 'listing.max_video_size_mb',
    label: 'Dung lượng video tối đa',
    description: 'Dung lượng tối đa của mỗi video tải lên.',
    unit: 'MB',
    min: 1,
    max: 1000,
  },
  maxVideoDurationSec: {
    key: 'maxVideoDurationSec',
    settingKey: 'listing.max_video_duration_sec',
    label: 'Thời lượng video tối đa',
    description: 'Độ dài tối đa của mỗi video.',
    unit: 'giây',
    min: 1,
    max: 3600,
  },
};
const limitFields: readonly LimitField[] = Object.values(fieldConfig);

/** Chỉ chấp nhận số nguyên an toàn; kiểm tra thêm ở server bằng zod trước khi ghi DB. */
function integerValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (value === null || value === '') return null;
  return typeof value === 'number' && Number.isSafeInteger(value) ? null : { integer: true };
}

function numberControl(key: LimitKey): FormControl<number | null> {
  const { min, max } = fieldConfig[key];
  return new FormControl<number | null>(DEFAULT_PUBLIC_CONFIG[key], {
    validators: [Validators.required, Validators.min(min), Validators.max(max), integerValidator],
  });
}

@Component({
  selector: 'app-admin-system-settings-page',
  imports: [ReactiveFormsModule, RouterLink, Feedback],
  templateUrl: './system-settings.page.html',
  styleUrl: './system-settings.page.scss',
})
export class SystemSettingsPage implements OnInit {
  private readonly api = inject(AdminSystemSettingsApi);
  private readonly publicConfig = inject(PublicConfigService);
  readonly loading = new ActionState();
  readonly state = new ActionState();
  readonly fields = limitFields;
  readonly ready = signal(false);
  readonly settingsMeta = signal<SystemSettingEntry[]>([]);
  readonly defaults = signal<PublicConfig>({ ...DEFAULT_PUBLIC_CONFIG });
  readonly loaded = signal<PublicConfig | null>(null);
  readonly current = signal<PublicConfig | null>(null);
  readonly formValid = signal(true);
  readonly metaByKey = computed(
    () => new Map(this.settingsMeta().map((entry) => [entry.key, entry])),
  );
  readonly hasChanges = computed(() => {
    const current = this.current();
    const loaded = this.loaded();
    if (!current || !loaded) return false;
    return limitFields.some((field) => current[field.key] !== loaded[field.key]);
  });
  readonly canSave = computed(
    () =>
      this.formValid() &&
      this.hasChanges() &&
      !this.loading.busy() &&
      !this.state.busy(),
  );

  readonly form = new FormGroup({
    maxImages: numberControl('maxImages'),
    maxVideos: numberControl('maxVideos'),
    maxImageSizeMb: numberControl('maxImageSizeMb'),
    maxVideoSizeMb: numberControl('maxVideoSizeMb'),
    maxVideoDurationSec: numberControl('maxVideoDurationSec'),
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.syncFormState());
    this.syncFormState();
  }

  /** Tải cấu hình quản trị hiện tại; giữ form tương tác sau lần tải thành công đầu tiên. */
  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    await this.loading.run(async () => {
      const payload = await this.api.get();
      this.applyPayload(payload);
      this.ready.set(true);
    });
  }

  /** Khôi phục các giá trị mặc định của hệ thống vào form; admin vẫn cần bấm lưu để ghi DB. */
  restoreDefaults(): void {
    this.form.setValue({ ...this.defaults() });
    this.state.error.set('');
    this.state.message.set('');
  }

  async save(): Promise<void> {
    if (!this.formValid()) {
      this.form.markAllAsTouched();
      return;
    }
    const limits = this.current();
    if (!limits || !this.hasChanges()) return;
    await this.state.run(async () => {
      const payload = await this.api.update(limits);
      this.applyPayload(payload);
    }, 'Đã lưu cấu hình hệ thống.');
  }

  updatedAt(settingKey: string): string | undefined {
    const entry = this.metaByKey().get(settingKey);
    if (!entry) return undefined;
    return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(entry.updatedAt),
    );
  }

  private applyPayload(payload: AdminSystemSettings): void {
    this.settingsMeta.set(payload.settings);
    this.defaults.set({ ...payload.defaults });
    this.loaded.set({ ...payload.limits });
    this.form.setValue({ ...payload.limits });
    this.syncFormState();
    this.publicConfig.apply(payload.limits);
  }

  private syncFormState(): void {
    this.formValid.set(this.form.valid);
    const raw = this.form.getRawValue();
    if (
      typeof raw.maxImages !== 'number' ||
      typeof raw.maxVideos !== 'number' ||
      typeof raw.maxImageSizeMb !== 'number' ||
      typeof raw.maxVideoSizeMb !== 'number' ||
      typeof raw.maxVideoDurationSec !== 'number'
    ) {
      this.current.set(null);
      return;
    }
    this.current.set({
      maxImages: raw.maxImages,
      maxVideos: raw.maxVideos,
      maxImageSizeMb: raw.maxImageSizeMb,
      maxVideoSizeMb: raw.maxVideoSizeMb,
      maxVideoDurationSec: raw.maxVideoDurationSec,
    });
  }
}
