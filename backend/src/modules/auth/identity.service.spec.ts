import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { GoogleAccount, User } from "../../generated/prisma/client";
import type { DatabaseTransaction } from "../../shared/database/prisma";
import type { EphemeralAuth } from "./redis/ephemeral-auth";
import type { SessionService } from "./session.service";
import type { IssuedSession, PasswordScreen } from "./auth.types";
import { unauthorized } from "./auth.errors";
import { IdentityService } from "./identity.service";

type Repository = ConstructorParameters<typeof IdentityService>[0];

/** Tạo User đủ trường Prisma để kiểm tra service mà không cần database thật. */
function user(overrides: Partial<User> = {}): User {
  const now = new Date();
  return {
    id: randomUUID(),
    username: "google_user",
    passwordHash: null,
    usernameChangedAt: null,
    displayName: "Google User",
    status: "ACTIVE",
    role: "USER",
    deletionRequestedAt: null,
    bio: null,
    avatarMediaId: null,
    email: "user@example.com",
    emailVerifiedAt: now,
    phone: null,
    phoneVerifiedAt: null,
    provinceId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** Tạo định danh Google đã liên kết cho test. */
function account(userId: string, googleSubject: string): GoogleAccount {
  return { id: randomUUID(), userId, googleSubject, createdAt: new Date() };
}

/** Dựng IdentityService với ranh giới repository/session/provider giả cho unit test. */
function setup() {
  // Transaction giả chỉ cần xử lý advisory lock; các thao tác bảng do fake repository đảm nhiệm.
  const tx = { $queryRaw: vi.fn(async () => []) } as unknown as DatabaseTransaction;
  const repository = {
    transaction: async <T>(work: (client: DatabaseTransaction) => Promise<T>): Promise<T> =>
      work(tx),
    lock: vi.fn<Repository["lock"]>().mockResolvedValue(undefined),
    lockContact: vi.fn<Repository["lockContact"]>().mockResolvedValue(undefined),
    user: vi.fn<Repository["user"]>().mockResolvedValue(null),
    contact: vi.fn<Repository["contact"]>().mockResolvedValue(null),
    google: vi.fn<Repository["google"]>().mockResolvedValue(null),
    googleForUser: vi.fn<Repository["googleForUser"]>().mockResolvedValue(null),
    province: vi.fn<Repository["province"]>().mockResolvedValue(null),
    createUser: vi.fn<Repository["createUser"]>().mockImplementation(async (data) => {
      const emailVerifiedAt =
        data.emailVerifiedAt instanceof Date
          ? data.emailVerifiedAt
          : data.emailVerifiedAt
            ? new Date(data.emailVerifiedAt)
            : null;
      return user({
        id: data.id,
        username: data.username,
        displayName: data.displayName,
        email: data.email ?? null,
        emailVerifiedAt,
      });
    }),
    linkGoogle: vi
      .fn<Repository["linkGoogle"]>()
      .mockImplementation(async (userId, googleSubject) => account(userId, googleSubject)),
    verifiedContact: vi.fn<Repository["verifiedContact"]>().mockResolvedValue(undefined),
  };
  const issued: IssuedSession = {
    accessToken: "fixture-token",
    refreshToken: "fixture-refresh",
    expiresIn: 900,
    status: "ACTIVE",
  };
  const sessions: ConstructorParameters<typeof IdentityService>[1] = {
    create: vi.fn<SessionService["create"]>().mockResolvedValue(issued),
    requireCurrent: vi.fn<SessionService["requireCurrent"]>(),
  };
  const ephemeral: ConstructorParameters<typeof IdentityService>[2] = {
    issueProof: vi.fn<EphemeralAuth["issueProof"]>(),
    consumeProof: vi.fn<EphemeralAuth["consumeProof"]>(),
    consumeReauth: vi.fn<EphemeralAuth["consumeReauth"]>(),
    consumeOtp: vi.fn<EphemeralAuth["consumeOtp"]>(),
    limit: vi.fn<EphemeralAuth["limit"]>(),
    limits: {
      ip: { maximum: 60, seconds: 60 },
      password: { maximum: 10, seconds: 900 },
      reauth: { maximum: 5, seconds: 900 },
    },
  };
  const google = {
    verify: vi.fn<ConstructorParameters<typeof IdentityService>[3]["verify"]>(),
    verifyIdToken: vi.fn<ConstructorParameters<typeof IdentityService>[3]["verifyIdToken"]>(),
  };
  const passwords: PasswordScreen = { check: vi.fn<PasswordScreen["check"]>() };
  return {
    service: new IdentityService(repository, sessions, ephemeral, google, passwords),
    repository,
    sessions,
    google,
    tx,
    issued,
  };
}

describe("Google Identity Services sign-in", () => {
  it("auto-creates a verified account and links the Google subject for a new user", async () => {
    const { service, repository, sessions, google, tx, issued } = setup();
    google.verifyIdToken.mockResolvedValue({
      subject: "google-subject",
      email: " New.User@Example.COM ",
      verified: true,
      name: "New Google User",
    });
    const result = await service.googleSignIn({ credential: "fixture-id-token" });
    expect(result).toBe(issued);
    expect(google.verifyIdToken).toHaveBeenCalledWith("fixture-id-token");
    expect(repository.contact).toHaveBeenCalledWith("new.user@example.com", tx);
    const created = repository.createUser.mock.calls[0]?.[0];
    expect(created).toMatchObject({
      username: expect.stringMatching(/^g_[a-z0-9]+$/),
      displayName: "New Google User",
      email: "new.user@example.com",
      emailVerifiedAt: expect.any(Date),
    });
    expect(repository.lockContact).toHaveBeenCalledWith(tx, created?.id, "new.user@example.com");
    expect(repository.verifiedContact).toHaveBeenCalledWith(
      created?.id,
      "new.user@example.com",
      tx,
    );
    expect(repository.linkGoogle).toHaveBeenCalledWith(created?.id, "google-subject", tx);
    expect(sessions.create).toHaveBeenCalledWith(expect.any(Object), tx);
  });

  it("signs in an existing linked Google subject without creating another account", async () => {
    const { service, repository, sessions, google, tx, issued } = setup();
    const linked = user();
    repository.google.mockResolvedValue({ ...account(linked.id, "google-subject"), user: linked });
    repository.user.mockResolvedValue(linked);
    google.verifyIdToken.mockResolvedValue({
      subject: "google-subject",
      email: "user@example.com",
      verified: true,
    });
    await expect(service.googleSignIn({ credential: "fixture-id-token" })).resolves.toBe(issued);
    expect(repository.lock).toHaveBeenCalledWith(tx, linked.id);
    expect(sessions.create).toHaveBeenCalledWith(linked, tx);
    expect(repository.createUser).not.toHaveBeenCalled();
    expect(repository.linkGoogle).not.toHaveBeenCalled();
  });

  it("links an existing verified-email account and signs it in", async () => {
    const { service, repository, sessions, google, tx, issued } = setup();
    const existing = user({ email: "owner@example.com" });
    repository.contact.mockResolvedValue(existing);
    repository.user.mockResolvedValue(existing);
    google.verifyIdToken.mockResolvedValue({
      subject: "google-subject",
      email: "owner@example.com",
      verified: true,
    });
    await expect(service.googleSignIn({ credential: "fixture-id-token" })).resolves.toBe(issued);
    expect(repository.lock).toHaveBeenCalledWith(tx, existing.id);
    expect(repository.linkGoogle).toHaveBeenCalledWith(existing.id, "google-subject", tx);
    expect(sessions.create).toHaveBeenCalledWith(existing, tx);
    expect(repository.createUser).not.toHaveBeenCalled();
  });

  it("rejects unverified Google emails and invalid tokens without starting a transaction", async () => {
    const { service, repository, google } = setup();
    google.verifyIdToken.mockResolvedValue({
      subject: "google-subject",
      email: "user@example.com",
      verified: false,
    });
    await expect(service.googleSignIn({ credential: "fixture-id-token" })).rejects.toMatchObject({
      status: 401,
    });
    google.verifyIdToken.mockRejectedValue(unauthorized());
    await expect(service.googleSignIn({ credential: "invalid-token" })).rejects.toMatchObject({
      status: 401,
    });
    expect(repository.createUser).not.toHaveBeenCalled();
    expect(repository.contact).not.toHaveBeenCalled();
  });
});
