import "dotenv/config";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL precisa estar configurada para executar as migrações.");
}

const pool = new Pool({ connectionString: databaseUrl });
const migrations = [
  "001_create_products.sql",
  "002_create_stock_movements.sql",
  "003_create_orders.sql",
  "004_add_order_cancellation.sql",
  "005_create_app_users.sql",
];

try {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  for (const name of migrations) {
    const applied = await pool.query("SELECT name FROM schema_migrations WHERE name = $1", [name]);
    if (applied.rowCount) continue;

    const migration = await readFile(new URL(`../../migrations/${name}`, import.meta.url), "utf8");
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      await client.query(migration);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      console.log(`Migração ${name} executada.`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
} finally {
  await pool.end();
}
