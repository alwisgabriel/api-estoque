import { z } from "zod";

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
