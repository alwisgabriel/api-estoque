import type { CreateMovementInput, StockBalance, StockMovement } from "./movement.js";

export type RecordMovementResult =
  | { status: "created"; movement: StockMovement; balance: StockBalance }
  | { status: "product_not_found" }
  | { status: "insufficient_stock"; balance: StockBalance };

export interface StockRepository {
  recordMovement(productId: string, input: CreateMovementInput): Promise<RecordMovementResult>;
  listMovements(productId: string): Promise<StockMovement[] | null>;
  getBalance(productId: string): Promise<StockBalance | null>;
}
