import { Router } from "express";
import { authenticate, requireAdmin, type SessionService } from "../auth";
import type { createSettingsController } from "./http/settings.controller";

/** Endpoint công khai chỉ trả giới hạn upload; preferences yêu cầu ACTIVE, admin yêu cầu vai trò ADMIN. */
export function createSettingsRouter(
  controller: ReturnType<typeof createSettingsController>,
  sessions: SessionService,
): Router {
  const router = Router();
  const active = authenticate(sessions);
  router.get("/config/public", controller.publicConfig);
  router.get("/users/me/settings", active, controller.getMine);
  router.patch("/users/me/settings", active, controller.patchMine);
  router.get("/admin/system-settings", active, requireAdmin, controller.getAdmin);
  router.patch("/admin/system-settings", active, requireAdmin, controller.patchAdmin);
  return router;
}
