import { z } from "zod";
import {
  listingLimitBounds,
  type ListingLimits,
  type ThemePreference,
} from "./settings.types";

export const themeSchema = z.enum(["light", "dark", "system"]);
export const languageSchema = z
  .string()
  .trim()
  .min(2)
  .max(10)
  .regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/);

export const userSettingsPatchSchema = z
  .strictObject({
    theme: themeSchema.optional(),
    language: languageSchema.optional(),
    notifyEmail: z.boolean().optional(),
    notifyChat: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one setting is required.",
  });

export type UserSettingsPatch = z.infer<typeof userSettingsPatchSchema>;

function listingLimit(key: keyof ListingLimits) {
  const { min, max } = listingLimitBounds[key];
  return z.number().int().min(min).max(max);
}

/** PATCH cấu hình vận hành yêu cầu đủ 5 khóa số nguyên trong giới hạn đã duyệt. */
export const listingLimitsSchema = z.strictObject({
  maxImages: listingLimit("maxImages"),
  maxVideos: listingLimit("maxVideos"),
  maxImageSizeMb: listingLimit("maxImageSizeMb"),
  maxVideoSizeMb: listingLimit("maxVideoSizeMb"),
  maxVideoDurationSec: listingLimit("maxVideoDurationSec"),
});

export type ListingLimitsInput = z.infer<typeof listingLimitsSchema>;

/** Chuẩn hóa theme từ database/input về đúng tập giá trị đã duyệt. */
export function validTheme(value: string): ThemePreference {
  return value === "dark" || value === "system" ? value : "light";
}
