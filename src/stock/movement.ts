import { z } from "zod";

export const createMovementSchema = z.object({
  type: z.enum(["IN", "OUT"]),
  quantity: z.number().int().positive(),
}).strict();

export type CreateMovementInput = z.infer<typeof createMovementSchema>;

export type StockMovement = CreateMovementInput & {
  id: string;
  productId: string;
  orderId: string | null;
  createdAt: string;
};

export type StockBalance = {
  productId: string;
  quantity: number;
};
