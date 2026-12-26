import type { Page } from "../shared/pagination.js";
import type { CreateProductInput, Product, ProductListQuery } from "./product.js";

export interface ProductRepository {
  list(query: ProductListQuery): Promise<Page<Product>>;
  create(input: CreateProductInput): Promise<Product | null>;
}
