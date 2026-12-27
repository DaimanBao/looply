import type { PrismaClient } from "../../generated/prisma/client";
import type { AuthConfig } from "../../config/auth-config";
import { AuthRepository } from "./auth.repository";
import { AccessTokens } from "./security/access-tokens";
import { PwnedPasswordScreen } from "./security/password";
import { RedisStore } from "./redis/redis-store";
import { EphemeralAuth } from "./redis/ephemeral-auth";
import { SessionService } from "./session.service";
import { IdentityService } from "./identity.service";
import { CredentialService } from "./credential.service";
import { OtpService } from "./otp.service";
import { FakeMessageProvider, HttpMessageProvider } from "./providers/message-provider";
import { TwilioSmsProvider } from "./providers/twilio-sms-provider";
import { TelegramSmsProvider } from "./providers/telegram-sms-provider";
import { SmtpEmailProvider } from "./providers/smtp-email-provider";
import { GoogleOidcVerifier } from "./providers/google-verifier";
import { createAuthController } from "./http/auth.controller";
import { createAuthRouter } from "./auth.routes";
import type { GoogleVerifier, MessageProvider, PasswordScreen } from "./auth.types";
import type { Logger } from "pino";

export type AuthProviders = {
  sms: MessageProvider;
  email: MessageProvider;
  google: GoogleVerifier;
  passwords: PasswordScreen;
};
/** Từ chối gateway thực thiếu cấu hình thay vì dựa vào non-null assertion sau khi phân tích cấu hình. */
function messageProvider(kind: "fake" | "http", url?: string, key?: string): MessageProvider {
  if (kind === "fake") return new FakeMessageProvider();
  if (!url || !key) throw new Error("Missing message provider configuration");
  return new HttpMessageProvider(url, key);
}
/** Chọn adapter SMS theo cấu hình; Twilio/Telegram nhận credential riêng, không dùng chung gateway http. */
function smsProvider(config: AuthConfig): MessageProvider {
  if (config.SMS_PROVIDER === "twilio") {
    if (!config.TWILIO_ACCOUNT_SID || !config.TWILIO_AUTH_TOKEN || !config.TWILIO_PHONE_NUMBER)
      throw new Error("Missing SMS provider configuration");
    return new TwilioSmsProvider(
      config.TWILIO_ACCOUNT_SID,
      config.TWILIO_AUTH_TOKEN,
      config.TWILIO_PHONE_NUMBER,
    );
  }
  if (config.SMS_PROVIDER === "telegram") {
    if (!config.TELEGRAM_BOT_TOKEN || !config.TELEGRAM_CHAT_ID)
      throw new Error("Missing SMS provider configuration");
    return new TelegramSmsProvider(config.TELEGRAM_BOT_TOKEN, config.TELEGRAM_CHAT_ID);
  }
  return messageProvider(config.SMS_PROVIDER, config.SMS_PROVIDER_URL, config.SMS_PROVIDER_KEY);
}
/** Chọn adapter email theo cấu hình; SMTP dùng credential riêng, giữ nguyên gateway http/fake. */
function emailProvider(config: AuthConfig): MessageProvider {
  if (config.EMAIL_PROVIDER === "smtp") {
    if (
      !config.SMTP_HOST ||
      config.SMTP_PORT === undefined ||
      config.SMTP_SECURE === undefined ||
      !config.SMTP_USER ||
      !config.SMTP_PASS
    )
      throw new Error("Missing email provider configuration");
    return new SmtpEmailProvider({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      user: config.SMTP_USER,
      pass: config.SMTP_PASS,
      from: config.SMTP_FROM ?? config.SMTP_USER,
    });
  }
  return messageProvider(
    config.EMAIL_PROVIDER,
    config.EMAIL_PROVIDER_URL,
    config.EMAIL_PROVIDER_KEY,
  );
}
/** Tạo provider bên ngoài có thể thay thế mà không đổi logic service giữa các môi trường. */
function createAuthProviders(config: AuthConfig): AuthProviders {
  if (
    config.environment === "production" &&
    (config.SMS_PROVIDER === "fake" || config.EMAIL_PROVIDER === "fake")
  )
    throw new Error("Production refuses fake message providers");
  return {
    sms: smsProvider(config),
    email: emailProvider(config),
    google: new GoogleOidcVerifier(config.GOOGLE_CLIENT_ID),
    passwords: new PwnedPasswordScreen(),
  };
}
/** Lắp ghép phụ thuộc module tường minh; startup/shutdown vẫn quản lý kết nối tài nguyên. */
export function createAuthModule(
  db: PrismaClient,
  config: AuthConfig,
  {
    logger,
    providers = createAuthProviders(config),
    redis = new RedisStore(config.REDIS_URL, logger),
    namespace = "looply:auth:",
  }: { logger?: Logger; providers?: AuthProviders; redis?: RedisStore; namespace?: string } = {},
) {
  const repository = new AuthRepository(db);
  const ephemeral = new EphemeralAuth(redis, config.AUTH_OTP_PEPPER, namespace, {
    ip: { maximum: config.AUTH_IP_LIMIT, seconds: config.AUTH_IP_WINDOW_SECONDS },
    password: { maximum: config.AUTH_PASSWORD_LIMIT, seconds: config.AUTH_PASSWORD_WINDOW_SECONDS },
    reauth: { maximum: config.AUTH_REAUTH_LIMIT, seconds: config.AUTH_REAUTH_WINDOW_SECONDS },
  });
  const sessions = new SessionService(
    repository,
    new AccessTokens(config.AUTH_JWT_SECRET, config.AUTH_ISSUER),
  );
  const identity = new IdentityService(
    repository,
    sessions,
    ephemeral,
    providers.google,
    providers.passwords,
  );
  const credentials = new CredentialService(
    repository,
    sessions,
    identity,
    ephemeral,
    providers.passwords,
  );
  const otp = new OtpService(repository, ephemeral, providers.sms, providers.email);
  const authRouter = createAuthRouter(
    createAuthController(identity, sessions, credentials, otp, config.environment === "production"),
    sessions,
    ephemeral,
    config.origins,
  );
  return {
    repository,
    ephemeral,
    sessions,
    identity,
    credentials,
    otp,
    redis,
    providers,
    routers: [authRouter],
  };
}
