import "dotenv/config";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL precisa estar configurada para executar as migrações.");
}

const pool = new Pool({ connectionString: databaseUrl });

try {
  const migration = await readFile(new URL("../migrations/001_create_products.sql", import.meta.url), "utf8");
  await pool.query(migration);
  console.log("Migração 001 executada.");
} finally {
  await pool.end();
}
