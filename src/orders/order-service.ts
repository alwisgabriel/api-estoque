import type { CreateOrderInput, Order, OrderSummary } from "./order.js";
import type { CancelOrderResult, CreateOrderResult, OrderRepository } from "./order-repository.js";

export class OrderService {
  constructor(private readonly repository: OrderRepository) {}

  create(input: CreateOrderInput): Promise<CreateOrderResult> {
    return this.repository.create(input);
  }

  list(limit: number): Promise<OrderSummary[]> {
    return this.repository.list(limit);
  }

  getById(orderId: string): Promise<Order | null> {
    return this.repository.getById(orderId);
  }

  cancel(orderId: string): Promise<CancelOrderResult> {
    return this.repository.cancel(orderId);
  }
}
