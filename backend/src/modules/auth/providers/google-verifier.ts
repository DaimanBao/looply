import { OAuth2Client, type LoginTicket } from "google-auth-library";
import { unauthorized, unavailable } from "../auth.errors";
import type { GoogleIdentity, GoogleVerifier } from "../auth.types";

export class GoogleOidcVerifier implements GoogleVerifier {
  /** Dùng audience đã cấu hình; không tin email/subject do client cung cấp. */
  constructor(
    private readonly clientId?: string,
    private readonly client: {
      verifyIdToken(options: { idToken: string; audience: string }): Promise<LoginTicket>;
    } = new OAuth2Client({ transporterOptions: { timeout: 5000, retry: false } }),
  ) {}

  /** Thiếu client ID là lỗi cấu hình provider, không phải token của người dùng sai. */
  private audience(): string {
    const clientId = this.clientId?.trim();
    if (!clientId) throw unavailable();
    return clientId;
  }

  /** Kiểm tra chữ ký/issuer/audience/hạn dùng của Google và nonce dùng một lần do server cấp. */
  async verify(credential: string, nonce: string): Promise<GoogleIdentity> {
    const clientId = this.audience();
    try {
      const ticket = await this.client.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      const payload = ticket.getPayload();
      if (
        !payload ||
        !payload.sub ||
        payload.nonce !== nonce ||
        (payload.azp && payload.azp !== clientId)
      )
        throw unauthorized();
      return {
        subject: payload.sub,
        email: payload.email?.trim().toLowerCase(),
        verified: payload.email_verified === true,
        name: payload.name,
      };
    } catch {
      throw unauthorized();
    }
  }

  /** Xác minh id_token từ Google Identity Services; bắt buộc email đã được Google xác minh. */
  async verifyIdToken(credential: string): Promise<GoogleIdentity> {
    const clientId = this.audience();
    try {
      const ticket = await this.client.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      const payload = ticket.getPayload();
      const email = payload?.email?.trim().toLowerCase();
      if (
        !payload ||
        !payload.sub ||
        payload.email_verified !== true ||
        !email ||
        (payload.azp && payload.azp !== clientId)
      )
        throw unauthorized();
      return {
        subject: payload.sub,
        email,
        verified: true,
        name: payload.name,
      };
    } catch {
      throw unauthorized();
    }
  }
}
