import "dotenv/config";
import Fastify from "fastify";
import { productRoutes } from "./products/product-routes.js";
import { PostgresProductRepository } from "./products/postgres-product-repository.js";
import { PostgresStockRepository } from "./stock/postgres-stock-repository.js";
import { StockService } from "./stock/stock-service.js";
import { stockRoutes } from "./stock/stock-routes.js";
import { database } from "./db/pool.js";
import { PostgresOrderRepository } from "./orders/postgres-order-repository.js";
import { OrderService } from "./orders/order-service.js";
import { orderRoutes } from "./orders/order-routes.js";

const app = Fastify({ logger: true });
const productRepository = new PostgresProductRepository(database);
const stockRepository = new PostgresStockRepository(database);
const stockService = new StockService(stockRepository);
const orderRepository = new PostgresOrderRepository(database);
const orderService = new OrderService(orderRepository);

app.get("/health", async () => {
  return { status: "ok" };
});

await app.register(productRoutes, { repository: productRepository });
await app.register(stockRoutes, { service: stockService });
await app.register(orderRoutes, { service: orderService });
app.addHook("onClose", async () => database.end());

const port = Number(process.env.PORT ?? 3001);

try {
  await app.listen({ host: "127.0.0.1", port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
