import nodemailer from "nodemailer";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GmailSmtpProvider } from "./gmail-smtp-provider";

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
  // Transport giả chỉ cần sendMail cho contract email; các method mạng khác không được gọi.
  const transport = { sendMail } as unknown as ReturnType<typeof nodemailer.createTransport>;
  return vi.spyOn(nodemailer, "createTransport").mockReturnValue(transport);
}

describe("Gmail SMTP email adapter", () => {
  afterEach(() => vi.restoreAllMocks());

  it("creates a Gmail transport and forwards the email payload", async () => {
    const sendMail = vi.fn().mockResolvedValue({ accepted: ["user@example.com"] });
    const createTransport = mockTransport(sendMail);
    const provider = new GmailSmtpProvider(config);
    const payload = {
      to: "user@example.com",
      subject: "Your Looply verification code",
      text: "Your Looply verification code is 123456. It expires in 5 minutes.",
      html: "<!doctype html><p>123456</p>",
    };
    await expect(provider.sendEmail(payload)).resolves.toBeUndefined();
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
    expect(sendMail.mock.calls[0]?.[0]).toEqual({ from: config.from, ...payload });
  });

  it("maps SMTP send failures to generic unavailable errors without leaking details", async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error("sensitive smtp error 123456"));
    mockTransport(sendMail);
    const provider = new GmailSmtpProvider(config);
    await expect(
      provider.sendEmail({
        to: "user@example.com",
        subject: "Your Looply verification code",
        html: "<p>123456</p>",
      }),
    ).rejects.toMatchObject({
      status: 503,
      code: "AUTH_UNAVAILABLE",
      message: "Authentication is temporarily unavailable.",
    });
  });
});
