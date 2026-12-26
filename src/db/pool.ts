import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL precisa estar configurada para iniciar a API.");
}

export const database = new Pool({ connectionString: databaseUrl });
