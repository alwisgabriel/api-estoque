import type { CreateProductInput, Product } from "./product.js";

export interface ProductRepository {
  list(): Promise<Product[]>;
  create(input: CreateProductInput): Promise<Product | null>;
}
