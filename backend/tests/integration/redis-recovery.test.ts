import { randomUUID } from "node:crypto";
import { createConnection, createServer, type Socket } from "node:net";
import { createClient } from "redis";
import request from "supertest";
import { expect, it } from "vitest";
import { createAuthFixture } from "../helpers/auth-fixture";
import { RedisStore } from "../../src/modules/auth/redis/redis-store";
import { createLogger } from "../../src/shared/logger/logger";

/** Chỉ cắt kết nối TCP của fixture, không thay đổi tiến trình hoặc cấu hình Redis. */
async function openProxy(target: URL) {
  const sockets = new Set<Socket>();
  let offline = false;
  let holdReplies = false;
  let attempts = 0;
  const server = createServer((incoming) => {
    attempts++;
    if (offline) {
      incoming.destroy();
      return;
    }
    const upstream = createConnection(Number(target.port || 6379), target.hostname);
    sockets.add(incoming);
    /** Đóng hai đầu cùng lúc để mô phỏng mất kết nối và dọn socket fixture. */
    function disconnect() {
      sockets.delete(incoming);
      incoming.destroy();
      upstream.destroy();
    }
    incoming.on("close", disconnect).on("error", disconnect);
    upstream.on("close", disconnect).on("error", disconnect);
    incoming.pipe(upstream);
    upstream.on("data", (chunk: Buffer) => {
      if (!holdReplies) incoming.write(chunk);
    });
  });
  await new Promise<void>((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test proxy port");
  const url = new URL(target);
  url.hostname = "127.0.0.1";
  url.port = String(address.port);
  return {
    url: url.toString(),
    /** Tạo outage lặp lại trên cùng endpoint, kể cả khi đang reconnect. */
    setOffline(value: boolean) {
      offline = value;
      if (value) for (const socket of sockets) socket.destroy();
    },
    /** Mất phản hồi sau khi Redis đã áp dụng lệnh ghi. */
    holdReplies() {
      holdReplies = true;
    },
    /** Cho phép handshake và lệnh mới nhận phản hồi sau outage. */
    resume() {
      holdReplies = false;
      offline = false;
    },
    /** Đếm handshake TCP để xác minh runtime dừng reconnect. */
    attempts() {
      return attempts;
    },
    /** Đóng riêng kết nối do fixture mở. */
    async close() {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}

/** Xác minh Redis thật chọn DB test trước khi proxy gửi lệnh ghi. */
async function testRedis() {
  const target = new URL(process.env.TEST_REDIS_URL ?? "");
  if (
    target.protocol !== "redis:" ||
    !["127.0.0.1", "localhost"].includes(target.hostname) ||
    !/^\/[1-9]\d*$/.test(target.pathname)
  ) {
    throw new Error("Recovery fixture requires a loopback Redis test database");
  }
  const observer = createClient({
    url: target.toString(),
    socket: { reconnectStrategy: false },
  });
  observer.on("error", () => {});
  try {
    await observer.connect();
    const info = await observer.sendCommand(["CLIENT", "INFO"]);
    expect(info).toMatch(new RegExp(`(?:^| )db=${target.pathname.slice(1)}(?: |$)`));
    return { observer, proxy: await openProxy(target) };
  } catch (error) {
    observer.destroy();
    throw error;
  }
}

it("recovers Auth and Reminder without bypassing OTP, quotas or session checks", async () => {
  const { observer, proxy } = await testRedis();
  try {
    const logs: string[] = [];
    const logger = createLogger("info", {
      /** Giữ log chuyển trạng thái để phát hiện cảnh báo trùng lặp khi retry. */
      write: (line) => logs.push(line),
    });
    const fixture = await createAuthFixture(undefined, { redisUrl: proxy.url, logger });
    try {
      const user = await fixture.user();
      const login = await request(fixture.app)
        .post("/api/auth/login/password")
        .send({ username: user.username, password: "Fixture passphrase 928!" });
      expect(login.status).toBe(200);
      const bearer = { type: "bearer" } as const;
      const token: string = login.body.accessToken;
      const revoked = await fixture.db.$transaction((tx) => fixture.sessions.create(user, tx));
      const revokedPrincipal = await fixture.sessions.authenticate(revoked.accessToken);
      await fixture.sessions.revoke(revokedPrincipal, revokedPrincipal.sessionId);
      const binding = { purpose: "LOGIN_PHONE", destination: "+84900000000" } as const;
      const otp = await fixture.ephemeral.requestOtp(binding);
      await fixture.ephemeral.limit("recovery-quota", 1, 60);

      for (let cycle = 0; cycle < 2; cycle++) {
        proxy.setOffline(true);
        await expect(
          fixture.ephemeral.consumeOtp(binding, otp.challengeId, otp.code),
        ).rejects.toMatchObject({ status: 503 });
        await Promise.all([
          request(fixture.app).post("/api/auth/refresh").expect(503),
          request(fixture.app).post("/api/auth/otp/request").send({}).expect(503),
          request(fixture.app)
            .post("/api/reminders/presentation")
            .auth(token, bearer)
            .send({})
            .expect(503),
          request(fixture.app).get("/api/users/me").auth(token, bearer).expect(200),
          request(fixture.app).get("/api/users/me").auth(revoked.accessToken, bearer).expect(401),
          request(fixture.app).get("/api/users/me").auth("invalid", bearer).expect(401),
        ]);
        proxy.resume();
        await expect
          .poll(() => fixture.redis.eval("return 1", [], []).catch(() => 0), { timeout: 5000 })
          .toBe(1);
        await expect(fixture.ephemeral.limit("recovery-quota", 1, 60)).rejects.toMatchObject({
          status: 429,
        });
      }
      await fixture.ephemeral.consumeOtp(binding, otp.challengeId, otp.code);
      await expect(
        fixture.ephemeral.consumeOtp(binding, otp.challengeId, otp.code),
      ).rejects.toMatchObject({ status: 401 });
      const granted = await request(fixture.app)
        .post("/api/reminders/presentation")
        .auth(token, bearer)
        .send({})
        .expect(200);
      expect(granted.body.items.length).toBeGreaterThan(0);
      const consumed = await request(fixture.app)
        .post("/api/reminders/presentation")
        .auth(token, bearer)
        .send({})
        .expect(200);
      expect(consumed.body.items).toEqual([]);
      expect(logs.map((line) => JSON.parse(line).code)).toEqual([
        "REDIS_CONNECTION_LOST",
        "REDIS_CONNECTION_RESTORED",
        "REDIS_CONNECTION_LOST",
        "REDIS_CONNECTION_RESTORED",
      ]);
      expect(logs.join()).not.toContain(proxy.url);
    } finally {
      await fixture.dispose();
    }
  } finally {
    await proxy.close();
    observer.destroy();
  }
}, 20_000);

it("rejects ambiguous and offline writes without replay, and stops reconnection on close", async () => {
  const { observer, proxy } = await testRedis();
  const store = new RedisStore(proxy.url);
  const key = `looply:test:${randomUUID()}:counter`;
  const increment = "return redis.call('INCR',KEYS[1])";
  try {
    proxy.setOffline(true);
    await expect(store.connect()).rejects.toMatchObject({ status: 503 });
    expect(proxy.attempts()).toBe(1);
    proxy.resume();
    await store.connect();
    proxy.holdReplies();
    const pending = expect(store.eval(increment, [key], [])).rejects.toMatchObject({
      status: 503,
    });
    await expect.poll(() => observer.get(key)).toBe("1");
    proxy.setOffline(true);
    await pending;
    await expect(store.eval(increment, [key], [])).rejects.toMatchObject({ status: 503 });
    proxy.resume();
    await expect
      .poll(() => store.eval("return 1", [], []).catch(() => 0), { timeout: 5000 })
      .toBe(1);
    expect(await observer.get(key)).toBe("1");

    const previous = proxy.attempts();
    proxy.setOffline(true);
    await expect.poll(() => proxy.attempts(), { timeout: 5000 }).toBeGreaterThan(previous);
    store.stopReconnecting();
    const closed = proxy.attempts();
    proxy.resume();
    await new Promise((resolve) => setTimeout(resolve, 2500));
    expect(proxy.attempts()).toBe(closed);
    await expect(store.eval(increment, [key], [])).rejects.toMatchObject({ status: 503 });
  } finally {
    await store.close();
    try {
      await observer.del(key);
    } finally {
      observer.destroy();
      await proxy.close();
    }
  }
}, 20_000);
