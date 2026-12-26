import type { Pool } from "pg";
import type { CreateMovementInput, StockBalance, StockMovement } from "./movement.js";
import type { RecordMovementResult, StockRepository } from "./stock-repository.js";

type MovementRow = {
  id: string;
  product_id: string;
  type: "IN" | "OUT";
  quantity: number;
  order_id: string | null;
  created_at: Date;
};

type BalanceRow = { quantity: number };

function toMovement(row: MovementRow): StockMovement {
  return {
    id: row.id,
    productId: row.product_id,
    orderId: row.order_id,
    type: row.type,
    quantity: row.quantity,
    createdAt: row.created_at.toISOString(),
  };
}

function toBalance(productId: string, quantity: number): StockBalance {
  return { productId, quantity };
}

export class PostgresStockRepository implements StockRepository {
  constructor(private readonly pool: Pool) {}

  async recordMovement(productId: string, input: CreateMovementInput): Promise<RecordMovementResult> {
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");
      const product = await client.query("SELECT id FROM products WHERE id = $1 FOR UPDATE", [productId]);

      if (!product.rowCount) {
        await client.query("ROLLBACK");
        return { status: "product_not_found" };
      }

      const balanceResult = await client.query<BalanceRow>(`
        SELECT COALESCE(SUM(CASE WHEN type = 'IN' THEN quantity ELSE -quantity END), 0)::int AS quantity
        FROM stock_movements
        WHERE product_id = $1
      `, [productId]);
      const currentQuantity = balanceResult.rows[0]?.quantity ?? 0;
      const nextQuantity = currentQuantity + (input.type === "IN" ? input.quantity : -input.quantity);

      if (nextQuantity < 0) {
        await client.query("ROLLBACK");
        return { status: "insufficient_stock", balance: toBalance(productId, currentQuantity) };
      }

      const movementResult = await client.query<MovementRow>(`
        INSERT INTO stock_movements (product_id, type, quantity)
        VALUES ($1, $2, $3)
        RETURNING id, product_id, type, quantity, order_id, created_at
      `, [productId, input.type, input.quantity]);
      const row = movementResult.rows[0];

      if (!row) throw new Error("O banco não retornou a movimentação criada.");

      await client.query("COMMIT");
      return {
        status: "created",
        movement: toMovement(row),
        balance: toBalance(productId, nextQuantity),
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async listMovements(productId: string): Promise<StockMovement[] | null> {
    const product = await this.pool.query("SELECT id FROM products WHERE id = $1", [productId]);
    if (!product.rowCount) return null;

    const result = await this.pool.query<MovementRow>(`
      SELECT id, product_id, type, quantity, order_id, created_at
      FROM stock_movements
      WHERE product_id = $1
      ORDER BY created_at, id
    `, [productId]);

    return result.rows.map(toMovement);
  }

  async getBalance(productId: string): Promise<StockBalance | null> {
    const result = await this.pool.query<BalanceRow>(`
      SELECT p.id, COALESCE(SUM(CASE WHEN sm.type = 'IN' THEN sm.quantity ELSE -sm.quantity END), 0)::int AS quantity
      FROM products p
      LEFT JOIN stock_movements sm ON sm.product_id = p.id
      WHERE p.id = $1
      GROUP BY p.id
    `, [productId]);

    const row = result.rows[0];
    return row ? toBalance(productId, row.quantity) : null;
  }
}
