import type { Pool } from "pg";
import type { CreateProductInput, Product } from "./product.js";
import type { ProductRepository } from "./product-repository.js";

type ProductRow = {
  id: string;
  name: string;
  sku: string;
  price_in_cents: number;
  active: boolean;
  created_at: Date;
};

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    priceInCents: row.price_in_cents,
    active: row.active,
    createdAt: row.created_at.toISOString(),
  };
}

export class PostgresProductRepository implements ProductRepository {
  constructor(private readonly pool: Pool) {}

  async list(): Promise<Product[]> {
    const result = await this.pool.query<ProductRow>(`
      SELECT id, name, sku, price_in_cents, active, created_at
      FROM products
      ORDER BY created_at, id
    `);

    return result.rows.map(toProduct);
  }

  async create(input: CreateProductInput): Promise<Product | null> {
    const result = await this.pool.query<ProductRow>(`
      INSERT INTO products (name, sku, price_in_cents)
      VALUES ($1, $2, $3)
      ON CONFLICT (sku) DO NOTHING
      RETURNING id, name, sku, price_in_cents, active, created_at
    `, [input.name, input.sku, input.priceInCents]);

    const row = result.rows[0];
    return row ? toProduct(row) : null;
  }
}
