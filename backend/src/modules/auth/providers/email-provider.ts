import { GmailSmtpProvider } from "./gmail-smtp-provider";

export type SendEmailPayload = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export interface EmailProvider {
  sendEmail(payload: SendEmailPayload): Promise<void>;
}

export class FakeEmailProvider implements EmailProvider {
  private readonly deliveries = new Map<string, { code?: string; expiresAt: number }>();

  /** Chỉ giữ bản gửi local/test, không đưa nội dung thư vào HTTP response hoặc log. */
  async sendEmail(payload: SendEmailPayload): Promise<void> {
    for (const [key, delivery] of this.deliveries)
      if (delivery.expiresAt <= Date.now()) this.deliveries.delete(key);
    if (this.deliveries.size >= 1000) this.deliveries.clear();
    const code = payload.text?.match(/verification code is (\d{6})/i)?.[1];
    const delivery = { code, expiresAt: Date.now() + 300000 };
    this.deliveries.set(payload.to, delivery);
    // Xóa bản rõ cả khi tiến trình rảnh; timer cũ không được xóa bản gửi thay thế.
    setTimeout(() => {
      if (this.deliveries.get(payload.to) === delivery) this.deliveries.delete(payload.to);
    }, 300000).unref();
  }

  /** Chỉ cung cấp mã OTP mới nhất cho fixture test cùng tiến trình; không HTTP route nào truy cập hàm này. */
  lastCode(destination: string): string | undefined {
    const delivery = this.deliveries.get(destination);
    return delivery && delivery.expiresAt > Date.now() ? delivery.code : undefined;
  }
}

export type EmailProviderConfig = {
  EMAIL_PROVIDER?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: number;
  SMTP_SECURE?: boolean;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_FROM?: string;
};

/** Chọn adapter email theo cấu hình; `smtp` là alias tương thích của `gmail_smtp`. */
export function createEmailProvider(config: EmailProviderConfig): EmailProvider {
  const kind = config.EMAIL_PROVIDER?.trim() || "gmail_smtp";
  if (kind === "fake") return new FakeEmailProvider();
  if (kind === "gmail_smtp" || kind === "smtp") {
    if (
      !config.SMTP_HOST ||
      config.SMTP_PORT === undefined ||
      config.SMTP_SECURE === undefined ||
      !config.SMTP_USER ||
      !config.SMTP_PASS
    )
      throw new Error("Missing email provider configuration");
    return new GmailSmtpProvider({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      user: config.SMTP_USER,
      pass: config.SMTP_PASS,
      from: config.SMTP_FROM ?? config.SMTP_USER,
    });
  }
  throw new Error(`Unsupported email provider: ${kind}`);
}
