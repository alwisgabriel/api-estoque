import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createOrderSchema, orderListQuerySchema } from "./order.js";
import type { OrderService } from "./order-service.js";

const orderIdSchema = z.uuid();
type OrderRoutesOptions = { service: OrderService };

export async function orderRoutes(app: FastifyInstance, options: OrderRoutesOptions) {
  const { service } = options;

  app.post("/orders", async (request, reply) => {
    const input = createOrderSchema.safeParse(request.body);
    if (!input.success) {
      return reply.code(400).send({
        error: "INVALID_ORDER",
        message: "Envie de 1 a 50 produtos diferentes, cada um com quantidade entre 1 e 1000.",
      });
    }

    const result = await service.create(input.data);
    if (result.status === "product_not_found") {
      return reply.code(404).send({
        error: "PRODUCT_NOT_FOUND",
        message: "Um produto do pedido não foi encontrado.",
        productId: result.productId,
      });
    }
    if (result.status === "product_inactive") {
      return reply.code(409).send({
        error: "PRODUCT_INACTIVE",
        message: "Um produto do pedido está inativo.",
        productId: result.productId,
      });
    }
    if (result.status === "insufficient_stock") {
      return reply.code(409).send({
        error: "INSUFFICIENT_STOCK",
        message: "Não há saldo suficiente para um dos produtos do pedido.",
        productId: result.productId,
        available: result.available,
        requested: result.requested,
      });
    }

    return reply.code(201).send(result.order);
  });

  app.get("/orders", async (request, reply) => {
    const query = orderListQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        error: "INVALID_ORDER_FILTER",
        message: "Confira status, página e tamanho da página (1 a 100).",
      });
    }

    return service.list(query.data);
  });

  app.get<{ Params: { orderId: string } }>("/orders/:orderId", async (request, reply) => {
    const orderId = orderIdSchema.safeParse(request.params.orderId);
    if (!orderId.success) {
      return reply.code(400).send({ error: "INVALID_ORDER_ID", message: "Informe um ID de pedido válido." });
    }

    const order = await service.getById(orderId.data);
    if (!order) {
      return reply.code(404).send({ error: "ORDER_NOT_FOUND", message: "Pedido não encontrado." });
    }
    return order;
  });

  app.post<{ Params: { orderId: string } }>("/orders/:orderId/cancel", async (request, reply) => {
    const orderId = orderIdSchema.safeParse(request.params.orderId);
    if (!orderId.success) {
      return reply.code(400).send({ error: "INVALID_ORDER_ID", message: "Informe um ID de pedido válido." });
    }

    const result = await service.cancel(orderId.data);
    if (result.status === "not_found") {
      return reply.code(404).send({ error: "ORDER_NOT_FOUND", message: "Pedido não encontrado." });
    }

    return reply.code(200).send(result.order);
  });
}
