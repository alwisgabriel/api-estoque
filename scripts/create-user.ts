import "dotenv/config";
import { createUserSchema } from "../src/auth/user.js";
import { AuthService } from "../src/auth/auth-service.js";
import { PostgresAuthRepository } from "../src/auth/postgres-auth-repository.js";
import { database } from "../src/db/pool.js";

const result = createUserSchema.safeParse({
  email: process.env.NEW_USER_EMAIL,
  password: process.env.NEW_USER_PASSWORD,
});

if (!result.success) {
  console.error("Defina NEW_USER_EMAIL válido e NEW_USER_PASSWORD com 12 a 128 caracteres.");
  process.exitCode = 1;
} else {
  try {
    const service = new AuthService(new PostgresAuthRepository(database));
    const user = await service.createUser(result.data);

    if (!user) {
      console.error("Já existe uma conta com esse e-mail.");
      process.exitCode = 1;
    } else {
      console.log(`Conta criada para ${user.email}.`);
    }
  } catch {
    console.error("Não foi possível criar a conta. Confira o banco e as variáveis de ambiente.");
    process.exitCode = 1;
  }
}

await database.end();
