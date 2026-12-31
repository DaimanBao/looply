import type { RequestHandler } from "express";
import { forbidden } from "../auth.errors";
import { principal } from "./auth.middleware";

/** Chỉ cho phép tài khoản ACTIVE có vai trò ADMIN đi qua sau bước xác thực phiên. */
export const requireAdmin: RequestHandler = (_request, response, next) => {
  try {
    if (principal(response).role !== "ADMIN") throw forbidden();
    next();
  } catch (error) {
    next(error);
  }
};
