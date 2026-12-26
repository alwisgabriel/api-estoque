import { randomUUID } from "node:crypto";
import type { CreateProductInput, Product } from "./product.js";

export interface ProductRepository {
  list(): Product[];
  create(input: CreateProductInput): Product | null;
}

export class InMemoryProductRepository implements ProductRepository {
  private readonly products: Product[] = [];

  list(): Product[] {
    return [...this.products];
  }

  create(input: CreateProductInput): Product | null {
    const skuAlreadyExists = this.products.some((product) => product.sku === input.sku);

    if (skuAlreadyExists) {
      return null;
    }

    const product: Product = {
      ...input,
      id: randomUUID(),
      active: true,
      createdAt: new Date().toISOString(),
    };

    this.products.push(product);
    return product;
  }
}
