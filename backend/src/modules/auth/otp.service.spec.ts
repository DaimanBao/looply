import { describe, expect, it } from "vitest";
import { otpEmailPayload } from "./otp.service";

describe("OTP email payload", () => {
  it("keeps the OTP email copy in English with HTML and plain-text fallback", () => {
    const payload = otpEmailPayload("user@example.com", "123456");
    expect(payload).toMatchObject({
      to: "user@example.com",
      subject: "Your Looply verification code",
    });
    expect(payload.text).toBe(
      "Your Looply verification code is 123456. It expires in 5 minutes.",
    );
    expect(payload.html).toContain("<!doctype html>");
    expect(payload.html).toContain("123456");
    expect(payload.html).toContain("This code expires in 5 minutes.");
  });

  it("escapes OTP characters before inserting them into the HTML body", () => {
    const payload = otpEmailPayload("user@example.com", "<123>&\"'");
    expect(payload.html).toContain("&lt;123&gt;&amp;&quot;&#39;");
    expect(payload.html).not.toContain("<123>");
  });
});
