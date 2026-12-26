import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import { buildApp } from "../src/app.js";
import { hashPassword } from "../src/auth/password.js";

test("pedido e cancelamento atualizam estoque atomicamente", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) return;

  const pool = new pg.Pool({ connectionString });
  const app = await buildApp(pool, { logger: false, jwtSecret: "integration-test-secret-that-is-at-least-32-bytes" });
  const token = `TEST-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const userEmail = `${token.toLowerCase()}@example.test`;
  const userPassword = "integration-test-password-123";
  const productIds: string[] = [];
  const orderIds: string[] = [];
  let userId: string | undefined;

  try {
    await app.ready();
    const passwordHash = await hashPassword(userPassword);
    const userResult = await pool.query<{ id: string }>(`
      INSERT INTO app_users (email, password_hash)
      VALUES ($1, $2)
      RETURNING id
    `, [userEmail, passwordHash]);
    userId = userResult.rows[0]?.id;
    assert.ok(userId);

    const unauthorized = await app.inject({ url: "/products" });
    assert.equal(unauthorized.statusCode, 401);
    assert.equal((await app.inject({ url: "/health" })).statusCode, 200);

    const invalidLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: userEmail, password: "wrong-password-value" },
    });
    assert.equal(invalidLogin.statusCode, 401);

    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: userEmail, password: userPassword },
    });
    assert.equal(login.statusCode, 200);
    const accessToken = login.json<{ accessToken: string }>().accessToken;
    assert.ok(accessToken);

    for (let index = 0; index < 3; index++) {
      const repeatedLogin = await app.inject({
        method: "POST",
        url: "/auth/login",
        payload: { email: userEmail, password: "wrong-password-value" },
      });
      assert.equal(repeatedLogin.statusCode, 401);
    }
    const throttledLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: userEmail, password: "wrong-password-value" },
    });
    assert.equal(throttledLogin.statusCode, 429);

    const authorization = { authorization: `Bearer ${accessToken}` };

    for (const [index, quantity] of [5, 1].entries()) {
      const created = await app.inject({
        method: "POST",
        url: "/products",
        headers: authorization,
        payload: { name: `${token} product ${index}`, sku: `${token}-${index}`, priceInCents: 250 },
      });
      assert.equal(created.statusCode, 201);
      const product = created.json<{ id: string }>();
      productIds.push(product.id);

      const entry = await app.inject({
        method: "POST",
        url: `/products/${product.id}/movements`,
        headers: authorization,
        payload: { type: "IN", quantity },
      });
      assert.equal(entry.statusCode, 201);
    }

    const createdOrder = await app.inject({
      method: "POST",
      url: "/orders",
      headers: authorization,
      payload: { items: [{ productId: productIds[0], quantity: 3 }] },
    });
    assert.equal(createdOrder.statusCode, 201);
    const order = createdOrder.json<{ id: string; status: string }>();
    assert.equal(order.status, "CONFIRMED");
    orderIds.push(order.id);

    const cancellations = await Promise.all([
      app.inject({ method: "POST", url: `/orders/${order.id}/cancel`, headers: authorization }),
      app.inject({ method: "POST", url: `/orders/${order.id}/cancel`, headers: authorization }),
    ]);
    assert.deepEqual(cancellations.map((response) => response.statusCode), [200, 200]);
    assert.equal(cancellations[0].json().cancelledAt, cancellations[1].json().cancelledAt);

    const returns = await pool.query<{ total: number }>(`
      SELECT COUNT(*)::int AS total
      FROM stock_movements
      WHERE order_id = $1 AND type = 'IN'
    `, [order.id]);
    assert.equal(returns.rows[0]?.total, 1);

    const balance = await app.inject({ url: `/products/${productIds[0]}/stock`, headers: authorization });
    assert.equal(balance.json<{ quantity: number }>().quantity, 5);

    const orderCountBeforeFailure = await pool.query<{ total: number }>(`
      SELECT COUNT(DISTINCT order_id)::int AS total
      FROM order_items
      WHERE product_id = ANY($1::uuid[])
    `, [productIds]);
    const rejected = await app.inject({
      method: "POST",
      url: "/orders",
      headers: authorization,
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
    const balanceAfterFailure = await app.inject({ url: `/products/${productIds[0]}/stock`, headers: authorization });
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
    if (userId) await pool.query("DELETE FROM app_users WHERE id = $1", [userId]);
    await app.close();
  }
});
