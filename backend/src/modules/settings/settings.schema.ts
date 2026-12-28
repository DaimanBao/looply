import { z } from "zod";
import type { ThemePreference } from "./settings.types";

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

/** Chuẩn hóa theme từ database/input về đúng tập giá trị đã duyệt. */
export function validTheme(value: string): ThemePreference {
  return value === "dark" || value === "system" ? value : "light";
}
