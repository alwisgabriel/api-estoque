import assert from "node:assert/strict";
import test from "node:test";
import { AuthService } from "../src/auth/auth-service.js";
import type { AuthRepository } from "../src/auth/auth-repository.js";
import { hashPassword, verifyPassword } from "../src/auth/password.js";
import { loginSchema } from "../src/auth/user.js";

test("hash de senha valida a senha certa e rejeita outra", async () => {
  const password = "correct-horse-battery-123";
  const hash = await hashPassword(password);
  assert.notEqual(hash, password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("different-password-123", hash), false);
});

test("login normaliza e-mail e falha sem revelar se a conta existe", async () => {
  const password = "correct-horse-battery-123";
  const passwordHash = await hashPassword(password);
  const lookedUp: string[] = [];
  const repository: AuthRepository = {
    create: async () => null,
    findByEmail: async (email) => {
      lookedUp.push(email);
      if (email !== "owner@example.test") return null;
      return {
        id: "00000000-0000-4000-8000-000000000001",
        email,
        active: true,
        passwordHash,
      };
    },
  };
  const service = new AuthService(repository);
  const parsed = loginSchema.parse({ email: " OWNER@Example.Test ", password });
  const user = await service.login(parsed);

  assert.equal(user?.email, "owner@example.test");
  assert.deepEqual(lookedUp, ["owner@example.test"]);
  assert.equal(await service.login({ email: "missing@example.test", password }), null);
  assert.equal(await service.login({ email: "owner@example.test", password: "wrong-password-123" }), null);
});
