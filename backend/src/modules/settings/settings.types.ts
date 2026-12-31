import type { SettingValueType } from "../../generated/prisma/client";

/** Giá trị mặc định an toàn khi bảng system_settings chưa có dữ liệu hoặc tạm thời không đọc được. */
export type ListingLimits = {
  maxImages: number;
  maxVideos: number;
  maxImageSizeMb: number;
  maxVideoSizeMb: number;
  maxVideoDurationSec: number;
};

export type ListingLimitsSource = {
  listingLimits(): Promise<ListingLimits>;
};

export const defaultListingLimits: ListingLimits = {
  maxImages: 3,
  maxVideos: 1,
  maxImageSizeMb: 5,
  maxVideoSizeMb: 10,
  maxVideoDurationSec: 30,
};

/** Giới hạn hợp lệ dùng chung cho parse DB, validation PATCH và OpenAPI PublicConfig. */
export const listingLimitBounds: Record<keyof ListingLimits, { min: number; max: number }> = {
  maxImages: { min: 1, max: 20 },
  maxVideos: { min: 0, max: 10 },
  maxImageSizeMb: { min: 1, max: 500 },
  maxVideoSizeMb: { min: 1, max: 1000 },
  maxVideoDurationSec: { min: 1, max: 3600 },
};

export type SystemSettingSeed = {
  key: string;
  limit: keyof ListingLimits;
  value: string;
  valueType: SettingValueType;
  description: string;
};

export const systemSettingSeeds: readonly SystemSettingSeed[] = [
  {
    key: "listing.max_images",
    limit: "maxImages",
    value: "3",
    valueType: "number",
    description: "Số ảnh tối đa mỗi bài đăng",
  },
  {
    key: "listing.max_videos",
    limit: "maxVideos",
    value: "1",
    valueType: "number",
    description: "Số video tối đa mỗi bài đăng",
  },
  {
    key: "listing.max_image_size_mb",
    limit: "maxImageSizeMb",
    value: "5",
    valueType: "number",
    description: "Dung lượng ảnh tối đa - MB",
  },
  {
    key: "listing.max_video_size_mb",
    limit: "maxVideoSizeMb",
    value: "10",
    valueType: "number",
    description: "Dung lượng video tối đa - MB",
  },
  {
    key: "listing.max_video_duration_sec",
    limit: "maxVideoDurationSec",
    value: "30",
    valueType: "number",
    description: "Thời lượng video tối đa - giây",
  },
];

export type ThemePreference = "light" | "dark" | "system";

export type UserSettingsValues = {
  theme: ThemePreference;
  language: string;
  notifyEmail: boolean;
  notifyChat: boolean;
};

export const defaultUserSettings: UserSettingsValues = {
  theme: "light",
  language: "vi",
  notifyEmail: true,
  notifyChat: true,
};
