import { describe, expect, it } from "vitest";
import { TelegramSmsProvider } from "./telegram-sms-provider";

describe("Telegram SMS adapter", () => {
  it("sends OTP through Telegram Bot API with JSON body", async () => {
    const provider = new TelegramSmsProvider(
      "fixture-token",
      "fixture-chat",
      async (input, init) => {
        expect(String(input)).toBe("https://api.telegram.org/botfixture-token/sendMessage");
        expect(init?.method).toBe("POST");
        expect(init?.redirect).toBe("error");
        expect(init?.signal).toBeInstanceOf(AbortSignal);
        const headers = new Headers(init?.headers);
        expect(headers.get("Content-Type")).toBe("application/json");
        expect(JSON.parse(String(init?.body))).toEqual({
          chat_id: "fixture-chat",
          text: "Your Looply verification code for +84912345678 is 123456. It expires in 5 minutes.",
        });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    );
    await expect(provider.send("+84912345678", "123456")).resolves.toBeUndefined();
  });

  it("maps non-success Telegram responses to a generic unavailable error", async () => {
    const provider = new TelegramSmsProvider(
      "fixture-token",
      "fixture-chat",
      async () =>
        new Response(
          JSON.stringify({ ok: false, description: "sensitive provider error 123456" }),
          {
            status: 400,
          },
        ),
    );
    await expect(provider.send("+84912345678", "123456")).rejects.toMatchObject({
      status: 503,
      code: "AUTH_UNAVAILABLE",
      message: "Authentication is temporarily unavailable.",
    });
  });

  it("does not expose transport failures, credentials, or codes when fetch rejects", async () => {
    const provider = new TelegramSmsProvider("fixture-token", "fixture-chat", async () => {
      throw new Error("sensitive provider content 123456");
    });
    const error = await provider.send("+84912345678", "123456").catch((value: unknown) => value);
    expect(error).toMatchObject({
      status: 503,
      code: "AUTH_UNAVAILABLE",
      message: "Authentication is temporarily unavailable.",
    });
    expect(JSON.stringify(error)).not.toContain("fixture-");
    expect(String(error)).not.toContain("123456");
  });

  it("maps request timeout to a generic unavailable error", async () => {
    const provider = new TelegramSmsProvider(
      "fixture-token",
      "fixture-chat",
      async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          if (!signal) {
            reject(new Error("Missing timeout signal"));
            return;
          }
          const abort = () => reject(signal.reason ?? new Error("Request timed out"));
          if (signal.aborted) abort();
          else signal.addEventListener("abort", abort, { once: true });
        }),
      20,
    );
    await expect(provider.send("+84912345678", "123456")).rejects.toMatchObject({
      status: 503,
      code: "AUTH_UNAVAILABLE",
      message: "Authentication is temporarily unavailable.",
    });
  });
});
