import { describe, expect, it } from "vitest";
import { TwilioSmsProvider } from "./twilio-sms-provider";

describe("Twilio SMS adapter", () => {
  it("sends OTP through Twilio Messages API with Basic Auth and form body", async () => {
    const provider = new TwilioSmsProvider(
      "ACfixture",
      "fixture-token",
      "+17312488764",
      async (input, init) => {
        expect(String(input)).toBe(
          "https://api.twilio.com/2010-04-01/Accounts/ACfixture/Messages.json",
        );
        expect(init?.method).toBe("POST");
        expect(init?.redirect).toBe("error");
        expect(init?.signal).toBeInstanceOf(AbortSignal);
        const headers = new Headers(init?.headers);
        expect(headers.get("Authorization")).toBe(
          `Basic ${Buffer.from("ACfixture:fixture-token").toString("base64")}`,
        );
        expect(headers.get("Content-Type")).toBe("application/x-www-form-urlencoded");
        const body = new URLSearchParams(String(init?.body));
        expect(body.get("To")).toBe("+84912345678");
        expect(body.get("From")).toBe("+17312488764");
        expect(body.get("Body")).toBe(
          "Your Looply verification code is 123456. It expires in 5 minutes.",
        );
        return new Response(JSON.stringify({ sid: "SMfixture" }), { status: 201 });
      },
    );
    await expect(provider.send("+84912345678", "123456")).resolves.toBeUndefined();
  });

  it("normalizes Vietnamese local phone numbers to E.164 before calling Twilio", async () => {
    let body: URLSearchParams | undefined;
    const provider = new TwilioSmsProvider(
      "ACfixture",
      "fixture-token",
      "0912345678",
      async (_input, init) => {
        body = new URLSearchParams(String(init?.body));
        return new Response(null, { status: 201 });
      },
    );
    await provider.send("0987654321", "654321");
    expect(body?.get("To")).toBe("+84987654321");
    expect(body?.get("From")).toBe("+84912345678");
  });

  it("maps non-success Twilio responses to a generic unavailable error", async () => {
    const provider = new TwilioSmsProvider(
      "ACfixture",
      "fixture-token",
      "+17312488764",
      async () =>
        new Response(JSON.stringify({ code: 21211, message: "sensitive provider error 123456" }), {
          status: 400,
        }),
    );
    await expect(provider.send("+84912345678", "123456")).rejects.toMatchObject({
      status: 503,
      code: "AUTH_UNAVAILABLE",
      message: "Authentication is temporarily unavailable.",
    });
  });

  it("does not expose transport failures, credentials, or codes when fetch rejects", async () => {
    const provider = new TwilioSmsProvider(
      "ACfixture",
      "fixture-token",
      "+17312488764",
      async () => {
        throw new Error("sensitive provider content 123456");
      },
    );
    await expect(provider.send("+84912345678", "123456")).rejects.toMatchObject({
      status: 503,
      code: "AUTH_UNAVAILABLE",
      message: "Authentication is temporarily unavailable.",
    });
  });

  it("rejects invalid phone numbers without calling Twilio", async () => {
    let called = false;
    const provider = new TwilioSmsProvider(
      "ACfixture",
      "fixture-token",
      "+17312488764",
      async () => {
        called = true;
        return new Response(null, { status: 201 });
      },
    );
    await expect(provider.send("not-a-phone", "123456")).rejects.toMatchObject({
      status: 503,
      code: "AUTH_UNAVAILABLE",
    });
    expect(called).toBe(false);
  });
});
