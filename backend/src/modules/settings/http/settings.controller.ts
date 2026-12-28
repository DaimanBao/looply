import type { RequestHandler } from "express";
import { z } from "zod";
import { principal } from "../../auth";
import { validatedHandler } from "../../../shared/middleware/validate-request";
import { userSettingsPatchSchema } from "../settings.schema";
import type { SystemSettingsService } from "../system-settings.service";
import type { UserSettingsService } from "../user-settings.service";

/** Serialize cấu hình công khai và preferences riêng; không trộn dữ liệu người dùng. */
export function createSettingsController(system: SystemSettingsService, user: UserSettingsService) {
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
  return { publicConfig, getMine, patchMine };
}
