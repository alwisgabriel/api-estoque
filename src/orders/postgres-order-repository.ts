import type { Pool } from "pg";
import { createPage, type Page } from "../shared/pagination.js";
import type { CreateOrderInput, Order, OrderItem, OrderListQuery, OrderStatus, OrderSummary } from "./order.js";
import type { CancelOrderResult, CreateOrderResult, OrderRepository } from "./order-repository.js";

type ProductRow = {
  id: string;
  name: string;
  sku: string;
  price_in_cents: number;
  active: boolean;
};

type OrderRow = {
  id: string;
  status: OrderStatus;
  total_in_cents: string;
  created_at: Date;
  cancelled_at: Date | null;
};
type OrderItemRow = {
  product_id: string;
  product_name: string;
  product_sku: string;
  quantity: number;
  unit_price_in_cents: string;
  line_total_in_cents: string;
};

function toSummary(row: OrderRow): OrderSummary {
  return {
    id: row.id,
    status: row.status,
    totalInCents: Number(row.total_in_cents),
    createdAt: row.created_at.toISOString(),
    cancelledAt: row.cancelled_at?.toISOString() ?? null,
  };
}

function toItem(row: OrderItemRow): OrderItem {
  return {
    productId: row.product_id,
    name: row.product_name,
    sku: row.product_sku,
    quantity: row.quantity,
    unitPriceInCents: Number(row.unit_price_in_cents),
    lineTotalInCents: Number(row.line_total_in_cents),
  };
}

export class PostgresOrderRepository implements OrderRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: CreateOrderInput): Promise<CreateOrderResult> {
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");

      // Lock products in a stable order so two overlapping orders cannot deadlock by order of items.
      const productIds = input.items.map((item) => item.productId).sort();
      const products = new Map<string, ProductRow>();
      for (const productId of productIds) {
        const result = await client.query<ProductRow>(`
          SELECT id, name, sku, price_in_cents, active
          FROM products
          WHERE id = $1
          FOR UPDATE
        `, [productId]);
        const product = result.rows[0];
        if (product) products.set(productId, product);
      }

      for (const item of input.items) {
        const product = products.get(item.productId);
        if (!product) {
          await client.query("ROLLBACK");
          return { status: "product_not_found", productId: item.productId };
        }
        if (!product.active) {
          await client.query("ROLLBACK");
          return { status: "product_inactive", productId: item.productId };
        }

        const balanceResult = await client.query<{ quantity: number }>(`
          SELECT COALESCE(SUM(CASE WHEN type = 'IN' THEN quantity ELSE -quantity END), 0)::int AS quantity
          FROM stock_movements
          WHERE product_id = $1
        `, [item.productId]);
        const available = balanceResult.rows[0]?.quantity ?? 0;
        if (available < item.quantity) {
          await client.query("ROLLBACK");
          return {
            status: "insufficient_stock",
            productId: item.productId,
            available,
            requested: item.quantity,
          };
        }
      }

      const totalInCents = input.items.reduce((total, item) => {
        const product = products.get(item.productId);
        if (!product) throw new Error("Produto validado desapareceu durante a criação do pedido.");
        return total + product.price_in_cents * item.quantity;
      }, 0);

      const orderResult = await client.query<OrderRow>(`
        INSERT INTO orders (total_in_cents)
        VALUES ($1)
        RETURNING id, status, total_in_cents, created_at, cancelled_at
      `, [totalInCents]);
      const orderRow = orderResult.rows[0];
      if (!orderRow) throw new Error("O banco não retornou o pedido criado.");

      const items: OrderItem[] = [];
      for (const item of input.items) {
        const product = products.get(item.productId);
        if (!product) throw new Error("Produto validado desapareceu durante a criação do pedido.");
        const lineTotalInCents = product.price_in_cents * item.quantity;

        await client.query(`
          INSERT INTO order_items (
            order_id, product_id, product_name, product_sku, quantity,
            unit_price_in_cents, line_total_in_cents
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [orderRow.id, product.id, product.name, product.sku, item.quantity, product.price_in_cents, lineTotalInCents]);

        await client.query(`
          INSERT INTO stock_movements (product_id, type, quantity, order_id)
          VALUES ($1, 'OUT', $2, $3)
        `, [product.id, item.quantity, orderRow.id]);

        items.push({
          productId: product.id,
          name: product.name,
          sku: product.sku,
          quantity: item.quantity,
          unitPriceInCents: product.price_in_cents,
          lineTotalInCents,
        });
      }

      await client.query("COMMIT");
      return { status: "created", order: { ...toSummary(orderRow), items } };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async list(query: OrderListQuery): Promise<Page<OrderSummary>> {
    const values: string[] = [];
    const where = query.status ? "WHERE status = $1" : "";
    if (query.status) values.push(query.status);

    const totalResult = await this.pool.query<{ total: number }>(`
      SELECT COUNT(*)::int AS total
      FROM orders
      ${where}
    `, values);
    const total = totalResult.rows[0]?.total ?? 0;
    const pageValues: Array<string | number> = [...values, query.pageSize, (query.page - 1) * query.pageSize];
    const result = await this.pool.query<OrderRow>(`
      SELECT id, status, total_in_cents, created_at, cancelled_at
      FROM orders
      ${where}
      ORDER BY created_at DESC, id DESC
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}
    `, pageValues);
    return createPage(result.rows.map(toSummary), query.page, query.pageSize, total);
  }

  async getById(orderId: string): Promise<Order | null> {
    const result = await this.pool.query<OrderRow>(`
      SELECT id, status, total_in_cents, created_at, cancelled_at
      FROM orders
      WHERE id = $1
    `, [orderId]);
    const orderRow = result.rows[0];
    if (!orderRow) return null;

    const items = await this.pool.query<OrderItemRow>(`
      SELECT product_id, product_name, product_sku, quantity,
             unit_price_in_cents, line_total_in_cents
      FROM order_items
      WHERE order_id = $1
      ORDER BY product_sku, product_id
    `, [orderId]);

    return { ...toSummary(orderRow), items: items.rows.map(toItem) };
  }

  async cancel(orderId: string): Promise<CancelOrderResult> {
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");
      const orderResult = await client.query<OrderRow>(`
        SELECT id, status, total_in_cents, created_at, cancelled_at
        FROM orders
        WHERE id = $1
        FOR UPDATE
      `, [orderId]);
      const orderRow = orderResult.rows[0];

      if (!orderRow) {
        await client.query("ROLLBACK");
        return { status: "not_found" };
      }

      const itemsResult = await client.query<OrderItemRow>(`
        SELECT product_id, product_name, product_sku, quantity,
               unit_price_in_cents, line_total_in_cents
        FROM order_items
        WHERE order_id = $1
        ORDER BY product_id
      `, [orderId]);
      const items = itemsResult.rows.map(toItem);

      if (orderRow.status === "CONFIRMED") {
        // Use the same stable product lock order as order creation and stock operations.
        for (const item of items) {
          await client.query("SELECT id FROM products WHERE id = $1 FOR UPDATE", [item.productId]);
        }

        for (const item of items) {
          await client.query(`
            INSERT INTO stock_movements (product_id, type, quantity, order_id)
            VALUES ($1, 'IN', $2, $3)
          `, [item.productId, item.quantity, orderId]);
        }

        const updated = await client.query<OrderRow>(`
          UPDATE orders
          SET status = 'CANCELLED', cancelled_at = NOW()
          WHERE id = $1
          RETURNING id, status, total_in_cents, created_at, cancelled_at
        `, [orderId]);
        const updatedOrder = updated.rows[0];
        if (!updatedOrder) throw new Error("O banco não retornou o pedido cancelado.");

        await client.query("COMMIT");
        return { status: "cancelled", order: { ...toSummary(updatedOrder), items } };
      }

      await client.query("ROLLBACK");
      return { status: "cancelled", order: { ...toSummary(orderRow), items } };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
