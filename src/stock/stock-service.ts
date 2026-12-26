import type { CreateMovementInput, StockBalance, StockMovement } from "./movement.js";
import type { RecordMovementResult, StockRepository } from "./stock-repository.js";

export class StockService {
  constructor(private readonly repository: StockRepository) {}

  recordMovement(productId: string, input: CreateMovementInput): Promise<RecordMovementResult> {
    return this.repository.recordMovement(productId, input);
  }

  listMovements(productId: string): Promise<StockMovement[] | null> {
    return this.repository.listMovements(productId);
  }

  getBalance(productId: string): Promise<StockBalance | null> {
    return this.repository.getBalance(productId);
  }
}
