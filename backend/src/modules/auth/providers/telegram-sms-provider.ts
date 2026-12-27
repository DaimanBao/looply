import { unavailable } from "../auth.errors";
import type { MessageProvider } from "../auth.types";

const telegramApiBaseUrl = "https://api.telegram.org";

export class TelegramSmsProvider implements MessageProvider {
  /** Gọi Telegram Bot API bằng fetch thuần; hàm request và timeout được tiêm để kiểm thử. */
  constructor(
    private readonly botToken: string,
    private readonly chatId: string,
    private readonly request: typeof fetch = fetch,
    private readonly timeoutMs = 5000,
  ) {}

  /** Gửi mã OTP qua Telegram; lỗi HTTP hoặc mạng đều ánh xạ thành AUTH_UNAVAILABLE. */
  async send(destination: string, code: string): Promise<void> {
    try {
      const response = await this.request(`${telegramApiBaseUrl}/bot${this.botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: this.chatId,
          text: `Your Looply verification code for ${destination} is ${code}. It expires in 5 minutes.`,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: "error",
      });
      if (!response.ok) throw unavailable();
    } catch {
      throw unavailable();
    }
  }
}
