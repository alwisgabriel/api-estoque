import Fastify from "fastify";
import { productRoutes } from "./products/product-routes.js";
import { InMemoryProductRepository } from "./products/product-repository.js";

const app = Fastify({ logger: true });
const productRepository = new InMemoryProductRepository();

app.get("/health", async () => {
  return { status: "ok" };
});

await app.register(productRoutes, { repository: productRepository });

const port = Number(process.env.PORT ?? 3001);

try {
  await app.listen({ host: "127.0.0.1", port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
