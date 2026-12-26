import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import type { Page } from "../src/shared/pagination.js";
import type { Product, ProductListQuery } from "../src/products/product.js";
import type { ProductRepository } from "../src/products/product-repository.js";
import { productRoutes } from "../src/products/product-routes.js";
import type { OrderListQuery, OrderSummary } from "../src/orders/order.js";
import type { OrderRepository } from "../src/orders/order-repository.js";
import { OrderService } from "../src/orders/order-service.js";
import { orderRoutes } from "../src/orders/order-routes.js";

test("GET /products aplica busca, ativo e paginação e devolve metadados", async (context) => {
  let receivedQuery: ProductListQuery | undefined;
  const product: Product = {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Chá verde",
    sku: "CHA-VERDE",
    priceInCents: 350,
    active: true,
    createdAt: "2026-12-25T00:00:00.000Z",
  };
  const page: Page<Product> = { items: [product], page: 2, pageSize: 5, total: 6, totalPages: 2 };
  const repository: ProductRepository = {
    list: async (query) => { receivedQuery = query; return page; },
    create: async () => product,
  };
  const app = Fastify();
  context.after(() => app.close());
  await app.register(productRoutes, { repository });

  const response = await app.inject({ url: "/products?search=cha&active=true&page=2&pageSize=5" });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(receivedQuery, { search: "cha", active: true, page: 2, pageSize: 5 });
  assert.deepEqual(response.json(), page);
});

test("GET /products rejeita filtro fora dos limites", async (context) => {
  let repositoryCalled = false;
  const repository: ProductRepository = {
    list: async () => {
      repositoryCalled = true;
      return { items: [], page: 1, pageSize: 20, total: 0, totalPages: 0 };
    },
    create: async () => null,
  };
  const app = Fastify();
  context.after(() => app.close());
  await app.register(productRoutes, { repository });

  const response = await app.inject({ url: "/products?active=sometimes&pageSize=101" });
  assert.equal(response.statusCode, 400);
  assert.equal(repositoryCalled, false);
});

test("GET /orders filtra status e aplica paginação", async (context) => {
  let receivedQuery: OrderListQuery | undefined;
  const page: Page<OrderSummary> = {
    items: [], page: 3, pageSize: 10, total: 21, totalPages: 3,
  };
  const repository: OrderRepository = {
    create: async () => ({ status: "not_found", productId: "00000000-0000-4000-8000-000000000001" }),
    list: async (query) => { receivedQuery = query; return page; },
    getById: async () => null,
    cancel: async () => ({ status: "not_found" }),
  };
  const app = Fastify();
  context.after(() => app.close());
  await app.register(orderRoutes, { service: new OrderService(repository) });

  const response = await app.inject({ url: "/orders?status=CANCELLED&page=3&pageSize=10" });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(receivedQuery, { status: "CANCELLED", page: 3, pageSize: 10 });
  assert.deepEqual(response.json(), page);
});

test("GET /orders rejeita status inválido", async (context) => {
  let repositoryCalled = false;
  const repository: OrderRepository = {
    create: async () => ({ status: "not_found", productId: "00000000-0000-4000-8000-000000000001" }),
    list: async () => {
      repositoryCalled = true;
      return { items: [], page: 1, pageSize: 20, total: 0, totalPages: 0 };
    },
    getById: async () => null,
    cancel: async () => ({ status: "not_found" }),
  };
  const app = Fastify();
  context.after(() => app.close());
  await app.register(orderRoutes, { service: new OrderService(repository) });

  const response = await app.inject({ url: "/orders?status=PAID" });
  assert.equal(response.statusCode, 400);
  assert.equal(repositoryCalled, false);
});
