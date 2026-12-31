import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAuthFixture, type AuthFixture } from "../helpers/auth-fixture";
import type { Principal } from "../../src/modules/auth";

let fixture: AuthFixture;
let actor: { token: string; principal: Principal };

beforeEach(async () => {
  fixture = await createAuthFixture();
  const user = await fixture.user();
  const session = await fixture.db.$transaction((tx) => fixture.sessions.create(user, tx));
  actor = {
    token: session.accessToken,
    principal: await fixture.sessions.authenticate(session.accessToken),
  };
});

afterEach(async () => {
  fixture?.systemSettings.clearCache();
  if (fixture) await fixture.dispose();
});

describe("Settings API with real PostgreSQL", () => {
  it("returns public listing limits from system_settings and refreshes after cache clear", async () => {
    await request(fixture.app)
      .get("/api/config/public")
      .expect(200)
      .expect((response) => {
        expect(response.headers["cache-control"]).toBe("no-store");
        expect(response.body).toEqual({
          maxImages: 3,
          maxVideos: 1,
          maxImageSizeMb: 5,
          maxVideoSizeMb: 10,
          maxVideoDurationSec: 30,
        });
      });
    const original = await fixture.db.systemSetting.findUniqueOrThrow({
      where: { key: "listing.max_images" },
    });
    try {
      await fixture.db.systemSetting.update({
        where: { key: "listing.max_images" },
        data: { value: "2", updatedAt: new Date() },
      });
      await request(fixture.app)
        .get("/api/config/public")
        .expect(200)
        .expect((response) => {
          expect(response.body.maxImages).toBe(3);
        });
      fixture.systemSettings.clearCache();
      await request(fixture.app)
        .get("/api/config/public")
        .expect(200)
        .expect((response) => {
          expect(response.body.maxImages).toBe(2);
        });
    } finally {
      await fixture.db.systemSetting.update({
        where: { key: original.key },
        data: { value: original.value, updatedAt: original.updatedAt },
      });
      fixture.systemSettings.clearCache();
    }
  });

  it("requires auth and validates/upserts user preferences with defaults for new rows", async () => {
    await request(fixture.app).get("/api/users/me/settings").expect(401);
    await request(fixture.app).patch("/api/users/me/settings").send({ theme: "dark" }).expect(401);
    await request(fixture.app)
      .patch("/api/users/me/settings")
      .auth(actor.token, { type: "bearer" })
      .send({ theme: "invalid" })
      .expect(400);
    await request(fixture.app)
      .patch("/api/users/me/settings")
      .auth(actor.token, { type: "bearer" })
      .send({})
      .expect(400);
    await request(fixture.app)
      .get("/api/users/me/settings")
      .auth(actor.token, { type: "bearer" })
      .expect(200)
      .expect((response) => {
        expect(response.headers["cache-control"]).toBe("no-store");
        expect(response.body).toEqual({
          theme: "light",
          language: "vi",
          notifyEmail: true,
          notifyChat: true,
        });
      });
    await request(fixture.app)
      .patch("/api/users/me/settings")
      .auth(actor.token, { type: "bearer" })
      .send({ theme: "dark" })
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual({
          theme: "dark",
          language: "vi",
          notifyEmail: true,
          notifyChat: true,
        });
      });
    await request(fixture.app)
      .patch("/api/users/me/settings")
      .auth(actor.token, { type: "bearer" })
      .send({ language: "en", notifyChat: false })
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual({
          theme: "dark",
          language: "en",
          notifyEmail: true,
          notifyChat: false,
        });
      });
    expect(
      await fixture.db.userSetting.findUniqueOrThrow({
        where: { userId: actor.principal.userId },
      }),
    ).toMatchObject({ theme: "dark", language: "en", notifyChat: false });
  });

  it("cascades user preferences when the owning user row is deleted", async () => {
    await request(fixture.app)
      .patch("/api/users/me/settings")
      .auth(actor.token, { type: "bearer" })
      .send({ notifyEmail: false })
      .expect(200);
    await fixture.db.authSession.deleteMany({
      where: { userId: actor.principal.userId },
    });
    await fixture.db.user.delete({ where: { id: actor.principal.userId } });
    expect(
      await fixture.db.userSetting.findUnique({
        where: { userId: actor.principal.userId },
      }),
    ).toBeNull();
  });

  it("protects admin system settings with ACTIVE admin authorization", async () => {
    const valid = {
      maxImages: 4,
      maxVideos: 1,
      maxImageSizeMb: 5,
      maxVideoSizeMb: 10,
      maxVideoDurationSec: 30,
    };
    const bearer = { type: "bearer" as const };
    await request(fixture.app).get("/api/admin/system-settings").expect(401);
    await request(fixture.app)
      .patch("/api/admin/system-settings")
      .send(valid)
      .expect(401);
    await request(fixture.app)
      .get("/api/admin/system-settings")
      .auth(actor.token, bearer)
      .expect(403);
    await request(fixture.app)
      .patch("/api/admin/system-settings")
      .auth(actor.token, bearer)
      .send(valid)
      .expect(403);
    await request(fixture.app)
      .get("/api/users/me")
      .auth(actor.token, bearer)
      .expect(200)
      .expect((response) => {
        expect(response.body.isAdmin).toBe(false);
      });
    const adminUser = await fixture.user({ role: "ADMIN" });
    const adminSession = await fixture.db.$transaction((tx) =>
      fixture.sessions.create(adminUser, tx),
    );
    await request(fixture.app)
      .get("/api/users/me")
      .auth(adminSession.accessToken, bearer)
      .expect(200)
      .expect((response) => {
        expect(response.body.isAdmin).toBe(true);
      });
    await request(fixture.app)
      .get("/api/admin/system-settings")
      .auth(adminSession.accessToken, bearer)
      .expect(200)
      .expect((response) => {
        expect(response.headers["cache-control"]).toBe("no-store");
        expect(response.body.defaults).toEqual({
          maxImages: 3,
          maxVideos: 1,
          maxImageSizeMb: 5,
          maxVideoSizeMb: 10,
          maxVideoDurationSec: 30,
        });
        expect(response.body.settings).toHaveLength(5);
        expect(response.body.settings).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              key: "listing.max_images",
              valueType: "number",
              description: expect.any(String),
              updatedAt: expect.any(String),
            }),
          ]),
        );
      });
  });

  it("validates admin system settings and reflects saved values through public config immediately", async () => {
    const adminUser = await fixture.user({ role: "ADMIN" });
    const adminSession = await fixture.db.$transaction((tx) =>
      fixture.sessions.create(adminUser, tx),
    );
    const bearer = { type: "bearer" as const };
    const valid = {
      maxImages: 6,
      maxVideos: 2,
      maxImageSizeMb: 8,
      maxVideoSizeMb: 20,
      maxVideoDurationSec: 90,
    };
    const before = await fixture.db.systemSetting.findMany({ orderBy: { key: "asc" } });
    try {
      await request(fixture.app)
        .get("/api/config/public")
        .expect(200)
        .expect((response) => {
          expect(response.body).toEqual({
            maxImages: 3,
            maxVideos: 1,
            maxImageSizeMb: 5,
            maxVideoSizeMb: 10,
            maxVideoDurationSec: 30,
          });
        });
      for (const invalid of [
        {},
        { ...valid, maxImages: 0 },
        { ...valid, maxImages: 21 },
        { ...valid, maxVideos: -1 },
        { ...valid, maxImageSizeMb: 1.5 },
        { ...valid, maxVideoSizeMb: "10" },
        { ...valid, maxVideoDurationSec: 3601 },
        { ...valid, unknown: 1 },
      ])
        await request(fixture.app)
          .patch("/api/admin/system-settings")
          .auth(adminSession.accessToken, bearer)
          .send(invalid)
          .expect(400)
          .expect((response) => {
            expect(response.body.error).toMatchObject({
              code: "VALIDATION_ERROR",
              message: "The request contains invalid values.",
            });
            expect(response.body.error.details.length).toBeGreaterThan(0);
          });
      expect(
        (await fixture.db.systemSetting.findMany({ orderBy: { key: "asc" } })).map((row) => row.value),
      ).toEqual(before.map((row) => row.value));
      await request(fixture.app)
        .patch("/api/admin/system-settings")
        .auth(adminSession.accessToken, bearer)
        .send(valid)
        .expect(200)
        .expect((response) => {
          expect(response.body.limits).toEqual(valid);
          expect(response.body.settings).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ key: "listing.max_images", value: "6" }),
              expect.objectContaining({ key: "listing.max_video_duration_sec", value: "90" }),
            ]),
          );
        });
      await request(fixture.app)
        .get("/api/config/public")
        .expect(200)
        .expect((response) => {
          expect(response.body).toEqual(valid);
        });
    } finally {
      for (const row of before)
        await fixture.db.systemSetting.update({
          where: { key: row.key },
          data: { value: row.value, updatedAt: row.updatedAt },
        });
      fixture.systemSettings.clearCache();
    }
  });
});
