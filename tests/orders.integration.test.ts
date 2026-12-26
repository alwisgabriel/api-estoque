import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import { buildApp } from "../src/app.js";

test("pedido e cancelamento atualizam estoque atomicamente", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) return;

  const pool = new pg.Pool({ connectionString });
  const app = await buildApp(pool, { logger: false });
  const token = `TEST-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const productIds: string[] = [];
  const orderIds: string[] = [];

  try {
    await app.ready();
    for (const [index, quantity] of [5, 1].entries()) {
      const created = await app.inject({
        method: "POST",
        url: "/products",
        payload: { name: `${token} product ${index}`, sku: `${token}-${index}`, priceInCents: 250 },
      });
      assert.equal(created.statusCode, 201);
      const product = created.json<{ id: string }>();
      productIds.push(product.id);

      const entry = await app.inject({
        method: "POST",
        url: `/products/${product.id}/movements`,
        payload: { type: "IN", quantity },
      });
      assert.equal(entry.statusCode, 201);
    }

    const createdOrder = await app.inject({
      method: "POST",
      url: "/orders",
      payload: { items: [{ productId: productIds[0], quantity: 3 }] },
    });
    assert.equal(createdOrder.statusCode, 201);
    const order = createdOrder.json<{ id: string; status: string }>();
    assert.equal(order.status, "CONFIRMED");
    orderIds.push(order.id);

    const cancellations = await Promise.all([
      app.inject({ method: "POST", url: `/orders/${order.id}/cancel` }),
      app.inject({ method: "POST", url: `/orders/${order.id}/cancel` }),
    ]);
    assert.deepEqual(cancellations.map((response) => response.statusCode), [200, 200]);
    assert.equal(cancellations[0].json().cancelledAt, cancellations[1].json().cancelledAt);

    const returns = await pool.query<{ total: number }>(`
      SELECT COUNT(*)::int AS total
      FROM stock_movements
      WHERE order_id = $1 AND type = 'IN'
    `, [order.id]);
    assert.equal(returns.rows[0]?.total, 1);

    const balance = await app.inject({ url: `/products/${productIds[0]}/stock` });
    assert.equal(balance.json<{ quantity: number }>().quantity, 5);

    const orderCountBeforeFailure = await pool.query<{ total: number }>(`
      SELECT COUNT(DISTINCT order_id)::int AS total
      FROM order_items
      WHERE product_id = ANY($1::uuid[])
    `, [productIds]);
    const rejected = await app.inject({
      method: "POST",
      url: "/orders",
      payload: { items: [
        { productId: productIds[0], quantity: 2 },
        { productId: productIds[1], quantity: 2 },
      ] },
    });
    assert.equal(rejected.statusCode, 409);

    const orderCountAfterFailure = await pool.query<{ total: number }>(`
      SELECT COUNT(DISTINCT order_id)::int AS total
      FROM order_items
      WHERE product_id = ANY($1::uuid[])
    `, [productIds]);
    assert.equal(orderCountAfterFailure.rows[0]?.total, orderCountBeforeFailure.rows[0]?.total);
    const balanceAfterFailure = await app.inject({ url: `/products/${productIds[0]}/stock` });
    assert.equal(balanceAfterFailure.json<{ quantity: number }>().quantity, 5);
  } finally {
    if (productIds.length) {
      const relatedOrders = await pool.query<{ order_id: string }>(
        "SELECT DISTINCT order_id FROM order_items WHERE product_id = ANY($1::uuid[])",
        [productIds],
      );
      for (const row of relatedOrders.rows) orderIds.push(row.order_id);
      await pool.query("DELETE FROM stock_movements WHERE product_id = ANY($1::uuid[])", [productIds]);
    }
    const uniqueOrderIds = [...new Set(orderIds)];
    if (uniqueOrderIds.length) {
      await pool.query("DELETE FROM order_items WHERE order_id = ANY($1::uuid[])", [uniqueOrderIds]);
      await pool.query("DELETE FROM orders WHERE id = ANY($1::uuid[])", [uniqueOrderIds]);
    }
    if (productIds.length) await pool.query("DELETE FROM products WHERE id = ANY($1::uuid[])", [productIds]);
    await app.close();
  }
});
