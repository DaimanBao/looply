import nodemailer, { type Transporter } from "nodemailer";
import { unavailable } from "../auth.errors";
import type { EmailProvider, SendEmailPayload } from "./email-provider";

export type GmailSmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
};

export class GmailSmtpProvider implements EmailProvider {
  private readonly transporter: Transporter;
  private readonly from: string;

  /** Tạo transporter Gmail SMTP dùng chung; mọi kết nối có deadline ngắn để không treo request OTP. */
  constructor(config: GmailSmtpConfig) {
    this.from = config.from;
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 5000,
    });
  }

  /** Gửi email qua Gmail SMTP; lỗi xác thực/mạng/timeout đều ánh xạ thành AUTH_UNAVAILABLE. */
  async sendEmail(payload: SendEmailPayload): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        ...(payload.text === undefined ? {} : { text: payload.text }),
      });
    } catch {
      throw unavailable();
    }
  }
}
