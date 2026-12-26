import Fastify from "fastify";
import type { Pool } from "pg";
import { PostgresOrderRepository } from "./orders/postgres-order-repository.js";
import { orderRoutes } from "./orders/order-routes.js";
import { OrderService } from "./orders/order-service.js";
import { PostgresProductRepository } from "./products/postgres-product-repository.js";
import { productRoutes } from "./products/product-routes.js";
import { PostgresStockRepository } from "./stock/postgres-stock-repository.js";
import { stockRoutes } from "./stock/stock-routes.js";
import { StockService } from "./stock/stock-service.js";

type AppOptions = { logger?: boolean };

export async function buildApp(database: Pool, options: AppOptions = {}) {
  const app = Fastify({ logger: options.logger ?? true });
  const productRepository = new PostgresProductRepository(database);
  const stockRepository = new PostgresStockRepository(database);
  const orderRepository = new PostgresOrderRepository(database);

  app.get("/health", async () => ({ status: "ok" }));
  await app.register(productRoutes, { repository: productRepository });
  await app.register(stockRoutes, { service: new StockService(stockRepository) });
  await app.register(orderRoutes, { service: new OrderService(orderRepository) });
  app.addHook("onClose", async () => database.end());

  return app;
}
