import type { Pool } from "pg";
import type { AuthRepository, UserWithPassword } from "./auth-repository.js";
import type { AuthUser, CreateUserInput } from "./user.js";

type UserRow = {
  id: string;
  email: string;
  password_hash?: string;
  active: boolean;
};

function toUser(row: UserRow): AuthUser {
  return { id: row.id, email: row.email, active: row.active };
}

export class PostgresAuthRepository implements AuthRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: CreateUserInput, passwordHash: string): Promise<AuthUser | null> {
    const result = await this.pool.query<UserRow>(`
      INSERT INTO app_users (email, password_hash)
      VALUES ($1, $2)
      ON CONFLICT (email) DO NOTHING
      RETURNING id, email, active
    `, [input.email, passwordHash]);

    const row = result.rows[0];
    return row ? toUser(row) : null;
  }

  async findByEmail(email: string): Promise<UserWithPassword | null> {
    const result = await this.pool.query<UserRow>(`
      SELECT id, email, password_hash, active
      FROM app_users
      WHERE email = $1
    `, [email]);

    const row = result.rows[0];
    return row?.password_hash ? { ...toUser(row), passwordHash: row.password_hash } : null;
  }
}
