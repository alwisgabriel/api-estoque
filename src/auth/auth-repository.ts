import type { AuthUser, CreateUserInput } from "./user.js";

export type UserWithPassword = AuthUser & { passwordHash: string };

export interface AuthRepository {
  create(input: CreateUserInput, passwordHash: string): Promise<AuthUser | null>;
  findByEmail(email: string): Promise<UserWithPassword | null>;
}
