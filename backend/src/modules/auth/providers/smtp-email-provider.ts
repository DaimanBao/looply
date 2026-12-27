import nodemailer, { type Transporter } from "nodemailer";
import { unavailable } from "../auth.errors";
import type { MessageProvider } from "../auth.types";

export type SmtpEmailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
};

/** Thoát ký tự HTML trước khi đưa mã OTP vào nội dung email. */
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export class SmtpEmailProvider implements MessageProvider {
  private readonly transporter: Transporter;
  private readonly from: string;

  /** Tạo transporter SMTP dùng chung; mọi kết nối có deadline ngắn để không treo request OTP. */
  constructor(config: SmtpEmailConfig) {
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

  /** Gửi mã OTP qua SMTP; lỗi xác thực/mạng/timeout đều ánh xạ thành AUTH_UNAVAILABLE. */
  async send(destination: string, code: string): Promise<void> {
    const safeCode = escapeHtml(code);
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: destination,
        subject: "Your Looply verification code",
        text: `Your Looply verification code is ${code}. It expires in 5 minutes.`,
        html: `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f5f7f2;font-family:Arial,sans-serif;color:#20362d;">
    <div style="max-width:480px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #dfe6df;border-radius:12px;">
      <h1 style="margin:0 0 16px;font-size:22px;color:#226649;">Looply</h1>
      <p style="margin:0 0 12px;">Your Looply verification code is:</p>
      <p style="margin:0 0 16px;font-size:32px;font-weight:700;letter-spacing:6px;color:#164c35;">${safeCode}</p>
      <p style="margin:0;color:#68776f;">This code expires in 5 minutes. If you did not request this code, you can ignore this email.</p>
    </div>
  </body>
</html>`,
      });
    } catch {
      throw unavailable();
    }
  }
}
