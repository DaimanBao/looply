BEGIN;

CREATE TYPE "SettingValueType" AS ENUM ('number', 'boolean', 'string');

CREATE TABLE "system_settings" (
    "key" VARCHAR(100) NOT NULL,
    "value" VARCHAR(255) NOT NULL,
    "valueType" "SettingValueType" NOT NULL,
    "description" VARCHAR(300) NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "user_settings" (
    "userId" UUID NOT NULL,
    "theme" VARCHAR(16) NOT NULL DEFAULT 'light',
    "language" VARCHAR(10) NOT NULL DEFAULT 'vi',
    "notifyEmail" BOOLEAN NOT NULL DEFAULT true,
    "notifyChat" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "user_settings"
  ADD CONSTRAINT "user_settings_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_settings"
  ADD CONSTRAINT "ck_user_settings_theme"
  CHECK ("theme" IN ('light', 'dark', 'system'));

INSERT INTO "system_settings" ("key", "value", "valueType", "description", "updatedAt") VALUES
  ('listing.max_images', '3', 'number', 'Số ảnh tối đa mỗi bài đăng', CURRENT_TIMESTAMP),
  ('listing.max_videos', '1', 'number', 'Số video tối đa mỗi bài đăng', CURRENT_TIMESTAMP),
  ('listing.max_image_size_mb', '5', 'number', 'Dung lượng ảnh tối đa - MB', CURRENT_TIMESTAMP),
  ('listing.max_video_size_mb', '10', 'number', 'Dung lượng video tối đa - MB', CURRENT_TIMESTAMP),
  ('listing.max_video_duration_sec', '30', 'number', 'Thời lượng video tối đa - giây', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

COMMIT;
