import type { CreateOrderInput, Order, OrderSummary } from "./order.js";

export type CreateOrderResult =
  | { status: "created"; order: Order }
  | { status: "product_not_found"; productId: string }
  | { status: "product_inactive"; productId: string }
  | { status: "insufficient_stock"; productId: string; available: number; requested: number };

export type CancelOrderResult = { status: "cancelled"; order: Order } | { status: "not_found" };

export interface OrderRepository {
  create(input: CreateOrderInput): Promise<CreateOrderResult>;
  list(limit: number): Promise<OrderSummary[]>;
  getById(orderId: string): Promise<Order | null>;
  cancel(orderId: string): Promise<CancelOrderResult>;
}
