CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  total_in_cents BIGINT NOT NULL CHECK (total_in_cents >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  order_id UUID NOT NULL REFERENCES orders(id),
  product_id UUID NOT NULL REFERENCES products(id),
  product_name VARCHAR(120) NOT NULL,
  product_sku VARCHAR(64) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_in_cents BIGINT NOT NULL CHECK (unit_price_in_cents >= 0),
  line_total_in_cents BIGINT NOT NULL CHECK (line_total_in_cents >= 0),
  PRIMARY KEY (order_id, product_id)
);

CREATE INDEX IF NOT EXISTS orders_created_at_id_idx
  ON orders (created_at DESC, id DESC);

ALTER TABLE stock_movements
  ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES orders(id);

CREATE INDEX IF NOT EXISTS stock_movements_order_id_idx
  ON stock_movements (order_id)
  WHERE order_id IS NOT NULL;
