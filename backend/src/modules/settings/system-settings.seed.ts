import type { DatabaseTransaction } from "../../shared/database/prisma";
import { systemSettingSeeds } from "./settings.types";

/** Seed idempotent mặc định; giữ nguyên value do quản trị viên đã điều chỉnh. */
export async function seedSystemSettings(
  tx: Pick<DatabaseTransaction, "systemSetting">,
): Promise<void> {
  for (const seed of systemSettingSeeds)
    await tx.systemSetting.upsert({
      where: { key: seed.key },
      create: {
        key: seed.key,
        value: seed.value,
        valueType: seed.valueType,
        description: seed.description,
      },
      update: { valueType: seed.valueType, description: seed.description },
    });
}
