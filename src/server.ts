import "dotenv/config";
import { buildApp } from "./app.js";
import { database } from "./db/pool.js";

const app = await buildApp(database);

const port = Number(process.env.PORT ?? 3001);

try {
  await app.listen({ host: "127.0.0.1", port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
