import Fastify from "fastify";
import type { Pool } from "pg";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import { authRoutes } from "./auth/auth-routes.js";
import { AuthService } from "./auth/auth-service.js";
import { PostgresAuthRepository } from "./auth/postgres-auth-repository.js";
import { PostgresOrderRepository } from "./orders/postgres-order-repository.js";
import { orderRoutes } from "./orders/order-routes.js";
import { OrderService } from "./orders/order-service.js";
import { PostgresProductRepository } from "./products/postgres-product-repository.js";
import { productRoutes } from "./products/product-routes.js";
import { PostgresStockRepository } from "./stock/postgres-stock-repository.js";
import { stockRoutes } from "./stock/stock-routes.js";
import { StockService } from "./stock/stock-service.js";

type AppOptions = { logger?: boolean; jwtSecret?: string };

export async function buildApp(database: Pool, options: AppOptions = {}) {
  const jwtSecret = options.jwtSecret ?? process.env.JWT_SECRET;
  if (!jwtSecret || Buffer.byteLength(jwtSecret, "utf8") < 32) {
    throw new Error("JWT_SECRET precisa ter pelo menos 32 bytes. Gere um segredo local e configure o ambiente.");
  }

  const app = Fastify({ logger: options.logger ?? true });
  const productRepository = new PostgresProductRepository(database);
  const stockRepository = new PostgresStockRepository(database);
  const orderRepository = new PostgresOrderRepository(database);
  const authRepository = new PostgresAuthRepository(database);

  app.get("/health", async () => ({ status: "ok" }));
  await app.register(jwt, { secret: jwtSecret });
  await app.register(rateLimit, { global: false });
  await app.register(authRoutes, { service: new AuthService(authRepository) });
  await app.register(async (protectedApp) => {
    protectedApp.addHook("onRequest", async (request, reply) => {
      try {
        await request.jwtVerify();
      } catch {
        return reply.code(401).send({
          error: "UNAUTHORIZED",
          message: "Envie um token Bearer válido para acessar este recurso.",
        });
      }
    });

    await protectedApp.register(productRoutes, { repository: productRepository });
    await protectedApp.register(stockRoutes, { service: new StockService(stockRepository) });
    await protectedApp.register(orderRoutes, { service: new OrderService(orderRepository) });
  });
  app.addHook("onClose", async () => database.end());

  return app;
}
