import type { PrismaClient, SettingValueType } from "../../generated/prisma/client";
import type { DatabaseTransaction } from "../../shared/database/prisma";
import { lockResources } from "../../shared/database/locks";
import type { UserSettingsPatch } from "./settings.schema";

export class SettingsRepository {
  /** Dùng chung Prisma pool ứng dụng; mọi thao tác ghi đi qua transaction của service. */
  constructor(private readonly db: PrismaClient) {}

  /** Đọc toàn bộ cấu hình hệ thống kèm metadata cho màn hình quản trị và helper parse. */
  systemSettings() {
    return this.db.systemSetting.findMany({
      select: {
        key: true,
        value: true,
        valueType: true,
        description: true,
        updatedAt: true,
      },
      orderBy: { key: "asc" },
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

  /** Khóa đồng thời User quản trị và bảng cấu hình trước khi ghi để tránh race với phân quyền. */
  lockSystemSettings(tx: DatabaseTransaction, userId: string): Promise<void> {
    return lockResources(tx, [`user:${userId.toLowerCase()}`, "system_settings"]);
  }

  /** Upsert một khóa cấu hình; seed metadata giữ schema valueType/description ổn định. */
  saveSystemSetting(
    input: {
      key: string;
      value: string;
      valueType: SettingValueType;
      description: string;
    },
    tx: DatabaseTransaction,
  ) {
    return tx.systemSetting.upsert({
      where: { key: input.key },
      create: input,
      update: {
        value: input.value,
        valueType: input.valueType,
        description: input.description,
      },
    });
  }

  upsertUserSettings(userId: string, data: UserSettingsPatch, tx: DatabaseTransaction) {
    return tx.userSetting.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  }
}
