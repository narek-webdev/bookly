import { UserRole } from "@bookly/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IPasswordHasher } from "../src/core/interfaces/IPasswordHasher.js";
import { ConflictError } from "../src/core/errors/AppError.js";
import { AuthService } from "../src/modules/auth/application/AuthService.js";
import type { IUserRepository } from "../src/modules/users/domain/IUserRepository.js";
import { password, registration, user } from "./support/auth.js";

const users = {
  findById: vi.fn<IUserRepository["findById"]>(),
  findByEmail: vi.fn<IUserRepository["findByEmail"]>(),
  create: vi.fn<IUserRepository["create"]>(),
};
const passwords = {
  hash: vi.fn(async () => user.passwordHash),
  compare: vi.fn<IPasswordHasher["compare"]>(async () => true),
};
const tokens = { sign: vi.fn(() => "fixture-token"), verify: vi.fn(() => null) };
const auth = new AuthService(users, passwords, tokens, "dummy-fixture-hash");
const credentials = { email: " CUSTOMER@EXAMPLE.TEST ", password };
const safeUser = {
  id: user.id,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  role: user.role,
  createdAt: user.createdAt.toISOString(),
  updatedAt: user.updatedAt.toISOString(),
};

beforeEach(() => {
  vi.clearAllMocks();
  users.findById.mockResolvedValue(user);
  users.findByEmail.mockResolvedValue(user);
  users.create.mockResolvedValue(user);
  passwords.compare.mockResolvedValue(true);
});

describe("AuthService", () => {
  it("normalizes registration, hashes before persistence, and returns a safe CUSTOMER", async () => {
    users.findByEmail.mockResolvedValue(null);

    await expect(auth.register({ ...registration, email: credentials.email })).resolves.toEqual(
      safeUser,
    );
    expect(users.findByEmail).toHaveBeenCalledWith(user.email);
    expect(passwords.hash).toHaveBeenCalledWith(password);
    expect(users.create).toHaveBeenCalledWith({
      firstName: registration.firstName,
      lastName: registration.lastName,
      email: user.email,
      role: UserRole.CUSTOMER,
      passwordHash: user.passwordHash,
    });
    expect(passwords.hash.mock.invocationCallOrder[0]).toBeLessThan(
      users.create.mock.invocationCallOrder[0]!,
    );
    expect(tokens.sign).not.toHaveBeenCalled();
  });

  it("rejects an existing email before hashing", async () => {
    await expect(auth.register(registration)).rejects.toMatchObject({
      code: "EMAIL_ALREADY_EXISTS",
    });
    expect(passwords.hash).not.toHaveBeenCalled();
    expect(users.create).not.toHaveBeenCalled();
  });

  it("preserves a concurrent email conflict and propagates unexpected persistence failures", async () => {
    users.findByEmail.mockResolvedValue(null);
    users.create.mockRejectedValueOnce(new ConflictError());
    await expect(auth.register(registration)).rejects.toMatchObject({
      code: "EMAIL_ALREADY_EXISTS",
    });
    const outage = new Error("fixture outage");
    users.create.mockRejectedValueOnce(outage);
    await expect(auth.register(registration)).rejects.toBe(outage);
  });

  it("verifies the supplied password and signs the trusted identity for a valid login", async () => {
    await expect(auth.login(credentials)).resolves.toEqual({
      user: safeUser,
      token: "fixture-token",
    });
    expect(users.findByEmail).toHaveBeenCalledWith(user.email);
    expect(passwords.compare).toHaveBeenCalledWith(password, user.passwordHash);
    expect(tokens.sign).toHaveBeenCalledWith({ id: user.id, role: user.role });
  });

  it("uses the same invalid credentials error and compares against a dummy hash for an unknown account", async () => {
    passwords.compare.mockResolvedValueOnce(false);
    const expected = {
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid email or password.",
    };
    await expect(auth.login(credentials)).rejects.toMatchObject(expected);
    users.findByEmail.mockResolvedValue(null);
    await expect(auth.login(credentials)).rejects.toMatchObject(expected);
    expect(passwords.compare.mock.calls).toEqual([
      [password, user.passwordHash],
      [password, "dummy-fixture-hash"],
    ]);
    expect(tokens.sign).not.toHaveBeenCalled();
  });

  it("returns a safe current-user profile and rejects a removed account", async () => {
    await expect(auth.currentUser(user.id)).resolves.toEqual(safeUser);
    expect(users.findById).toHaveBeenCalledWith(user.id);
    users.findById.mockResolvedValue(null);
    await expect(auth.currentUser(user.id)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
