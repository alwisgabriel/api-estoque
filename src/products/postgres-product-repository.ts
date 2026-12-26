import type { Pool } from "pg";
import { createPage, type Page } from "../shared/pagination.js";
import type { CreateProductInput, Product, ProductListQuery } from "./product.js";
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

  async list(query: ProductListQuery): Promise<Page<Product>> {
    const conditions: string[] = [];
    const values: Array<string | boolean> = [];

    if (query.search) {
      values.push(`%${query.search}%`);
      conditions.push(`(name ILIKE $${values.length} OR sku ILIKE $${values.length})`);
    }
    if (query.active !== undefined) {
      values.push(query.active);
      conditions.push(`active = $${values.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const totalResult = await this.pool.query<{ total: number }>(`
      SELECT COUNT(*)::int AS total
      FROM products
      ${where}
    `, values);
    const total = totalResult.rows[0]?.total ?? 0;
    const pageValues = [...values, query.pageSize, (query.page - 1) * query.pageSize];
    const result = await this.pool.query<ProductRow>(`
      SELECT id, name, sku, price_in_cents, active, created_at
      FROM products
      ${where}
      ORDER BY created_at, id
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}
    `, pageValues);

    return createPage(result.rows.map(toProduct), query.page, query.pageSize, total);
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
