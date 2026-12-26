import type { AuthRepository } from "./auth-repository.js";
import { hashPassword, verifyPassword } from "./password.js";
import type { AuthenticatedUser, CreateUserInput, LoginInput } from "./user.js";

const dummyPasswordHash = hashPassword("nonexistent-user-timing-padding");

export class AuthService {
  constructor(private readonly repository: AuthRepository) {}

  async createUser(input: CreateUserInput) {
    const passwordHash = await hashPassword(input.password);
    return this.repository.create(input, passwordHash);
  }

  async login(input: LoginInput): Promise<AuthenticatedUser | null> {
    const user = await this.repository.findByEmail(input.email);
    const passwordHash = user?.passwordHash ?? await dummyPasswordHash;
    const passwordMatches = await verifyPassword(input.password, passwordHash);
    if (!user || !user.active || !passwordMatches) return null;
    return { id: user.id, email: user.email };
  }
}
