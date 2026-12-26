import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createMovementSchema } from "./movement.js";
import type { StockService } from "./stock-service.js";

const productIdSchema = z.uuid();

type StockRoutesOptions = { service: StockService };

export async function stockRoutes(app: FastifyInstance, options: StockRoutesOptions) {
  const { service } = options;

  app.post<{ Params: { productId: string } }>("/products/:productId/movements", async (request, reply) => {
    const productId = productIdSchema.safeParse(request.params.productId);
    const input = createMovementSchema.safeParse(request.body);

    if (!productId.success || !input.success) {
      return reply.code(400).send({
        error: "INVALID_MOVEMENT",
        message: "Informe um ID de produto válido, um tipo IN ou OUT e uma quantidade inteira positiva.",
      });
    }

    const result = await service.recordMovement(productId.data, input.data);

    if (result.status === "product_not_found") {
      return reply.code(404).send({ error: "PRODUCT_NOT_FOUND", message: "Produto não encontrado." });
    }

    if (result.status === "insufficient_stock") {
      return reply.code(409).send({
        error: "INSUFFICIENT_STOCK",
        message: "A saída excede o saldo disponível.",
        balance: result.balance,
      });
    }

    return reply.code(201).send(result);
  });

  app.get<{ Params: { productId: string } }>("/products/:productId/movements", async (request, reply) => {
    const productId = productIdSchema.safeParse(request.params.productId);
    if (!productId.success) {
      return reply.code(400).send({ error: "INVALID_PRODUCT_ID", message: "Informe um ID de produto válido." });
    }

    const movements = await service.listMovements(productId.data);
    if (!movements) {
      return reply.code(404).send({ error: "PRODUCT_NOT_FOUND", message: "Produto não encontrado." });
    }

    return movements;
  });

  app.get<{ Params: { productId: string } }>("/products/:productId/stock", async (request, reply) => {
    const productId = productIdSchema.safeParse(request.params.productId);
    if (!productId.success) {
      return reply.code(400).send({ error: "INVALID_PRODUCT_ID", message: "Informe um ID de produto válido." });
    }

    const balance = await service.getBalance(productId.data);
    if (!balance) {
      return reply.code(404).send({ error: "PRODUCT_NOT_FOUND", message: "Produto não encontrado." });
    }

    return balance;
  });
}
