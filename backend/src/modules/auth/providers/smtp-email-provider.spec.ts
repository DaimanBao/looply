import nodemailer from "nodemailer";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SmtpEmailProvider } from "./smtp-email-provider";

const config = {
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  user: "sender@gmail.com",
  pass: "fixture-app-password",
  from: "Looply <sender@gmail.com>",
};

/** Chỉ thay transport gửi thư; cấu hình kết nối vẫn đi qua createTransport thật của adapter. */
function mockTransport(sendMail: ReturnType<typeof vi.fn>) {
  // Transport giả chỉ cần sendMail cho contract OTP; các method mạng khác không được gọi.
  const transport = { sendMail } as unknown as ReturnType<typeof nodemailer.createTransport>;
  return vi.spyOn(nodemailer, "createTransport").mockReturnValue(transport);
}

describe("SMTP email adapter", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends a clean OTP email with HTML and plain-text fallback", async () => {
    const sendMail = vi.fn().mockResolvedValue({ accepted: ["user@example.com"] });
    const createTransport = mockTransport(sendMail);
    const provider = new SmtpEmailProvider(config);
    await expect(provider.send("user@example.com", "123456")).resolves.toBeUndefined();
    expect(createTransport).toHaveBeenCalledWith({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: { user: "sender@gmail.com", pass: "fixture-app-password" },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 5000,
    });
    expect(sendMail).toHaveBeenCalledOnce();
    const message = sendMail.mock.calls[0]?.[0] as {
      from: string;
      to: string;
      subject: string;
      text: string;
      html: string;
    };
    expect(message).toMatchObject({
      from: config.from,
      to: "user@example.com",
      subject: "Your Looply verification code",
    });
    expect(message.text).toContain("123456");
    expect(message.text).toContain("5 minutes");
    expect(message.html).toContain("<!doctype html>");
    expect(message.html).toContain("123456");
    expect(message.html).toContain("5 minutes");
  });

  it("maps SMTP send failures to generic unavailable errors without leaking details", async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error("sensitive smtp error 123456"));
    mockTransport(sendMail);
    const provider = new SmtpEmailProvider(config);
    await expect(provider.send("user@example.com", "123456")).rejects.toMatchObject({
      status: 503,
      code: "AUTH_UNAVAILABLE",
      message: "Authentication is temporarily unavailable.",
    });
  });
});
