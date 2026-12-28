import { Router } from "express";
import { authenticate, type SessionService } from "../auth";
import type { createSettingsController } from "./http/settings.controller";

/** Endpoint công khai chỉ trả giới hạn upload; preferences yêu cầu phiên ACTIVE. */
export function createSettingsRouter(
  controller: ReturnType<typeof createSettingsController>,
  sessions: SessionService,
): Router {
  const router = Router();
  const active = authenticate(sessions);
  router.get("/config/public", controller.publicConfig);
  router.get("/users/me/settings", active, controller.getMine);
  router.patch("/users/me/settings", active, controller.patchMine);
  return router;
}
