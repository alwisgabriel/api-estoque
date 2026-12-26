import { z } from "zod";
import { paginationQuerySchema } from "../shared/pagination.js";

export const createOrderSchema = z.object({
  items: z.array(z.object({
    productId: z.uuid(),
    quantity: z.number().int().min(1).max(1_000),
  }).strict()).min(1).max(50).superRefine((items, context) => {
    const ids = new Set<string>();
    items.forEach((item, index) => {
      if (ids.has(item.productId)) {
        context.addIssue({ code: "custom", path: [index, "productId"], message: "Produto repetido no pedido." });
      }
      ids.add(item.productId);
    });
  }),
}).strict();

export const orderListQuerySchema = paginationQuerySchema.extend({
  status: z.enum(["CONFIRMED", "CANCELLED"]).optional(),
}).strict();

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type OrderItemInput = CreateOrderInput["items"][number];
export type OrderStatus = "CONFIRMED" | "CANCELLED";
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

export type OrderItem = OrderItemInput & {
  name: string;
  sku: string;
  unitPriceInCents: number;
  lineTotalInCents: number;
};

export type OrderSummary = {
  id: string;
  status: OrderStatus;
  totalInCents: number;
  createdAt: string;
  cancelledAt: string | null;
};

export type Order = OrderSummary & { items: OrderItem[] };
