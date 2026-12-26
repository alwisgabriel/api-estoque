import { z } from "zod";
import { paginationQuerySchema } from "../shared/pagination.js";

export const createProductSchema = z.object({
  name: z.string().trim().min(1).max(120),
  sku: z.string().trim().min(1).max(64).transform((sku) => sku.toUpperCase()),
  priceInCents: z.number().int().nonnegative(),
}).strict();

export type CreateProductInput = z.infer<typeof createProductSchema>;

export type Product = CreateProductInput & {
  id: string;
  active: boolean;
  createdAt: string;
};

export const productListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).max(120).optional(),
  active: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
}).strict();

export type ProductListQuery = z.infer<typeof productListQuerySchema>;
