import type { PrismaClient } from "../../generated/prisma/client";
import type { DatabaseTransaction } from "../../shared/database/prisma";
import { lockResources } from "../../shared/database/locks";
import type { UserSettingsPatch } from "./settings.schema";

export class SettingsRepository {
  /** Dùng chung Prisma pool ứng dụng; mọi thao tác ghi đi qua transaction của service. */
  constructor(private readonly db: PrismaClient) {}

  /** Đọc toàn bộ cấu hình hệ thống để helper parse và cache phía ứng dụng. */
  systemSettings() {
    return this.db.systemSetting.findMany({
      select: { key: true, value: true, valueType: true },
    });
  }

  /** Trả null để service dùng giá trị mặc định khi người dùng chưa lưu preferences. */
  userSettings(userId: string) {
    return this.db.userSetting.findUnique({ where: { userId } });
  }

  transaction<T>(run: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return this.db.$transaction(run);
  }

  lockUser(tx: DatabaseTransaction, userId: string): Promise<void> {
    return lockResources(tx, [`user:${userId.toLowerCase()}`]);
  }

  upsertUserSettings(userId: string, data: UserSettingsPatch, tx: DatabaseTransaction) {
    return tx.userSetting.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  }
}
