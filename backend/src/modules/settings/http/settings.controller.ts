import type { RequestHandler } from "express";
import { z } from "zod";
import { principal } from "../../auth";
import { validatedHandler } from "../../../shared/middleware/validate-request";
import type { AdminSystemSettingsService } from "../admin-system-settings.service";
import { listingLimitsSchema, userSettingsPatchSchema } from "../settings.schema";
import type { SystemSettingsService } from "../system-settings.service";
import type { UserSettingsService } from "../user-settings.service";

/** Serialize cấu hình công khai, preferences riêng và cấu hình quản trị theo vai trò. */
export function createSettingsController(
  system: SystemSettingsService,
  user: UserSettingsService,
  admin: AdminSystemSettingsService,
) {
  const publicConfig: RequestHandler = async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await system.listingLimits());
  };
  const getMine: RequestHandler = async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await user.get(principal(response)));
  };
  const patchMine = validatedHandler(
    z.object({ body: userSettingsPatchSchema }),
    async ({ body }, response) => {
      response.setHeader("Cache-Control", "no-store");
      response.json(await user.update(principal(response), body));
    },
  );
  const getAdmin: RequestHandler = async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await admin.get(principal(response)));
  };
  const patchAdmin = validatedHandler(
    z.object({ body: listingLimitsSchema }),
    async ({ body }, response) => {
      response.setHeader("Cache-Control", "no-store");
      response.json(await admin.update(principal(response), body));
    },
  );
  return { publicConfig, getMine, patchMine, getAdmin, patchAdmin };
}
