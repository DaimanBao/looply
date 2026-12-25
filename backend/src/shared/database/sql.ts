import { Prisma, type PrismaClient } from "../../generated/prisma/client";
import type { DatabaseTransaction } from "./prisma";

type XminRelation = "media_assets" | "listing_card_snapshots";

/** Đọc đồng hồ PostgreSQL theo transaction sau khi đã giữ khóa. */
export async function dbNow(tx: DatabaseTransaction): Promise<Date> {
  const [row] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS now`;
  if (!row) throw new Error("Database clock unavailable");
  return row.now;
}

/** Đọc token MVCC xmin của hàng theo bảng nằm trong whitelist tĩnh. */
export async function xminVersion(
  tx: DatabaseTransaction | PrismaClient,
  relation: XminRelation,
  id: string,
): Promise<string | undefined> {
  const query =
    relation === "media_assets"
      ? Prisma.sql`SELECT xmin::text AS version FROM media_assets WHERE id=${id}::uuid`
      : Prisma.sql`SELECT xmin::text AS version FROM listing_card_snapshots WHERE id=${id}::uuid`;
  const [row] = await tx.$queryRaw<Array<{ version: string }>>(query);
  return row?.version;
}
