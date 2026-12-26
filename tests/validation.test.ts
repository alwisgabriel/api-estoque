import assert from "node:assert/strict";
import test from "node:test";
import { createProductSchema } from "../src/products/product.js";
import { createOrderSchema } from "../src/orders/order.js";

test("normaliza SKU para maiúsculas e rejeita preço negativo", () => {
  const valid = createProductSchema.safeParse({ name: " Chá ", sku: "cha-verde", priceInCents: 350 });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.name, "Chá");
    assert.equal(valid.data.sku, "CHA-VERDE");
  }

  const invalid = createProductSchema.safeParse({ name: "Chá", sku: "CHA", priceInCents: -1 });
  assert.equal(invalid.success, false);
});

test("aceita produtos diferentes e rejeita produto repetido no pedido", () => {
  const firstId = "00000000-0000-4000-8000-000000000001";
  const secondId = "00000000-0000-4000-8000-000000000002";
  const valid = createOrderSchema.safeParse({ items: [
    { productId: firstId, quantity: 2 },
    { productId: secondId, quantity: 1 },
  ] });
  assert.equal(valid.success, true);

  const duplicate = createOrderSchema.safeParse({ items: [
    { productId: firstId, quantity: 1 },
    { productId: firstId, quantity: 3 },
  ] });
  assert.equal(duplicate.success, false);
});

test("pedido exige pelo menos um item e limita a quantidade por item", () => {
  const productId = "00000000-0000-4000-8000-000000000001";
  assert.equal(createOrderSchema.safeParse({ items: [] }).success, false);
  assert.equal(createOrderSchema.safeParse({ items: [{ productId, quantity: 1_001 }] }).success, false);
});
