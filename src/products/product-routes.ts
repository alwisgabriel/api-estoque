import type { FastifyInstance } from "fastify";
import { createProductSchema } from "./product.js";
import type { ProductRepository } from "./product-repository.js";

type ProductRoutesOptions = {
  repository: ProductRepository;
};

export async function productRoutes(app: FastifyInstance, options: ProductRoutesOptions) {
  const { repository } = options;
  app.get("/products", async () => {
    return await repository.list();
  });

  app.post("/products", async (request, reply) => {
    const result = createProductSchema.safeParse(request.body);

    if (!result.success) {
      return reply.code(400).send({
        error: "INVALID_PRODUCT",
        message: "Confira os campos enviados para cadastrar o produto.",
      });
    }

    const product = await repository.create(result.data);

    if (!product) {
      return reply.code(409).send({
        error: "SKU_ALREADY_EXISTS",
        message: "Já existe um produto com esse SKU.",
      });
    }

    return reply.code(201).send(product);
  });
}
