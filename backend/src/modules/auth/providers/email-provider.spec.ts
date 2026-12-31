import nodemailer from "nodemailer";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmailProvider, FakeEmailProvider } from "./email-provider";
import { GmailSmtpProvider } from "./gmail-smtp-provider";

const smtp = {
  SMTP_HOST: "smtp.gmail.com",
  SMTP_PORT: 587,
  SMTP_SECURE: false,
  SMTP_USER: "sender@gmail.com",
  SMTP_PASS: "fixture-app-password",
  SMTP_FROM: "Looply <sender@gmail.com>",
};

describe("Email provider factory", () => {
  afterEach(() => vi.restoreAllMocks());

  it("defaults to Gmail SMTP and accepts the legacy smtp alias", () => {
    const createTransport = vi
      .spyOn(nodemailer, "createTransport")
      .mockReturnValue({ sendMail: vi.fn() } as never);
    expect(createEmailProvider(smtp)).toBeInstanceOf(GmailSmtpProvider);
    expect(createEmailProvider({ ...smtp, EMAIL_PROVIDER: "gmail_smtp" })).toBeInstanceOf(
      GmailSmtpProvider,
    );
    expect(createEmailProvider({ ...smtp, EMAIL_PROVIDER: "smtp" })).toBeInstanceOf(
      GmailSmtpProvider,
    );
    expect(createTransport).toHaveBeenCalledTimes(3);
  });

  it("throws clear errors for missing SMTP settings and unsupported providers", () => {
    expect(() => createEmailProvider({ EMAIL_PROVIDER: "gmail_smtp" })).toThrow(
      "Missing email provider configuration",
    );
    expect(() => createEmailProvider({ EMAIL_PROVIDER: "sendgrid" })).toThrow(
      "Unsupported email provider: sendgrid",
    );
  });

  it("returns a fake provider that retains the latest OTP code per destination", async () => {
    const provider = createEmailProvider({ EMAIL_PROVIDER: "fake" });
    expect(provider).toBeInstanceOf(FakeEmailProvider);
    if (!(provider instanceof FakeEmailProvider)) throw new Error("Expected fake provider");
    await provider.sendEmail({
      to: "user@example.com",
      subject: "Your Looply verification code",
      text: "Your Looply verification code is 123456. It expires in 5 minutes.",
      html: "<p>123456</p>",
    });
    expect(provider.lastCode("user@example.com")).toBe("123456");
    expect(provider.lastCode("other@example.com")).toBeUndefined();
  });
});
