import { faker } from '@faker-js/faker';
import type { ProductPayload } from '../api/models';
import { uniqueSuffix } from '../utils/random';

/** Fluent builder: `new ProductBuilder().withPrice(250).withStock(5).build()` */
export class ProductBuilder {
  private product: ProductPayload = {
    nome: `${faker.commerce.productName()} ${uniqueSuffix()}`,
    preco: faker.number.int({ min: 10, max: 2000 }),
    descricao: faker.commerce.productAdjective() + ' ' + faker.commerce.product(),
    quantidade: faker.number.int({ min: 20, max: 100 }),
  };

  withName(nome: string): this {
    this.product.nome = nome;
    return this;
  }
  withPrice(preco: number): this {
    this.product.preco = preco;
    return this;
  }
  withStock(quantidade: number): this {
    this.product.quantidade = quantidade;
    return this;
  }
  withDescription(descricao: string): this {
    this.product.descricao = descricao;
    return this;
  }
  build(): ProductPayload {
    return { ...this.product };
  }
}
