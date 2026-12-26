import "dotenv/config";
import Fastify from "fastify";
import { productRoutes } from "./products/product-routes.js";
import { PostgresProductRepository } from "./products/postgres-product-repository.js";
import { database } from "./db/pool.js";

const app = Fastify({ logger: true });
const productRepository = new PostgresProductRepository(database);

app.get("/health", async () => {
  return { status: "ok" };
});

await app.register(productRoutes, { repository: productRepository });
app.addHook("onClose", async () => database.end());

const port = Number(process.env.PORT ?? 3001);

try {
  await app.listen({ host: "127.0.0.1", port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
