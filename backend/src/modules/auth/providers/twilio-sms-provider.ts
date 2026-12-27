import { unavailable } from "../auth.errors";
import type { MessageProvider } from "../auth.types";

const twilioApiBaseUrl = "https://api.twilio.com/2010-04-01/Accounts";
const e164Pattern = /^\+[1-9][0-9]{7,14}$/;

/** Chuẩn hóa số Việt Nam dạng nội địa sang E.164 trước khi gửi Twilio. */
function normalizeVietnamesePhone(value: string): string {
  const trimmed = value.trim();
  return /^0[0-9]{9}$/.test(trimmed) ? `+84${trimmed.slice(1)}` : trimmed;
}

export class TwilioSmsProvider implements MessageProvider {
  /** Gọi Twilio Messages API bằng fetch thuần; hàm request được tiêm để kiểm thử. */
  constructor(
    private readonly accountSid: string,
    private readonly authToken: string,
    private readonly fromNumber: string,
    private readonly request: typeof fetch = fetch,
  ) {}

  /** Gửi mã OTP qua Twilio; lỗi HTTP hoặc mạng đều ánh xạ thành AUTH_UNAVAILABLE. */
  async send(destination: string, code: string): Promise<void> {
    const to = normalizeVietnamesePhone(destination);
    const from = normalizeVietnamesePhone(this.fromNumber);
    if (!e164Pattern.test(to) || !e164Pattern.test(from)) throw unavailable();
    try {
      const response = await this.request(
        `${twilioApiBaseUrl}/${encodeURIComponent(this.accountSid)}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${this.accountSid}:${this.authToken}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            To: to,
            From: from,
            Body: `Your Looply verification code is ${code}. It expires in 5 minutes.`,
          }).toString(),
          signal: AbortSignal.timeout(5000),
          redirect: "error",
        },
      );
      if (!response.ok) throw unavailable();
    } catch {
      throw unavailable();
    }
  }
}
