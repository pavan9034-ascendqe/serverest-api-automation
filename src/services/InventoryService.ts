import { expect } from '@playwright/test';
import type { Product, ProductPayload, ServeRestApi } from '../api';
import { verify } from '../assertions/ApiAssert';
import { ProductBuilder } from '../builders/ProductBuilder';
import { HTTP } from '../constants/httpStatus';
import { MSG } from '../constants/messages';
import { productSchema } from '../schemas';
import type { ResourceTracker } from '../utils/ResourceTracker';

/** Business workflows for the catalogue and stock. */
export class InventoryService {
  constructor(
    private readonly api: ServeRestApi,
    private readonly tracker: ResourceTracker,
  ) {}

  /** Creates a product as admin (auto-cleaned) and returns it with its ID. */
  async createProduct(adminToken: string, payload: ProductPayload = new ProductBuilder().build()): Promise<Product> {
    const res = await this.api.products.create(payload, adminToken);
    verify(res).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS);
    this.tracker.trackProduct(res.body._id);
    return { ...payload, _id: res.body._id };
  }

  async getProduct(id: string): Promise<Product> {
    const res = await this.api.products.getById(id);
    verify(res).hasStatus(HTTP.OK).matchesSchema(productSchema);
    return res.body;
  }

  async getStock(id: string): Promise<number> {
    return (await this.getProduct(id)).quantidade;
  }

  async expectStock(id: string, expected: number): Promise<void> {
    expect(await this.getStock(id), `Stock of product ${id}`).toBe(expected);
  }

  /**
   * PUT is a full replacement, so the CURRENT server state is read first and only `changes` are applied.
   * (Sending a stale in-memory copy would silently overwrite stock that carts have already deducted.)
   */
  async updateProduct(adminToken: string, product: Pick<Product, '_id'>, changes: Partial<ProductPayload>): Promise<Product> {
    const { _id, ...current } = await this.getProduct(product._id);
    const updated: ProductPayload = {
      nome: current.nome,
      preco: current.preco,
      descricao: current.descricao,
      quantidade: current.quantidade,
      ...changes,
    };
    verify(await this.api.products.update(_id, updated, adminToken)).hasStatus(HTTP.OK).hasMessage(MSG.PUT_SUCCESS);
    return { ...updated, _id };
  }

  async deleteAndVerify(adminToken: string, id: string): Promise<void> {
    verify(await this.api.products.remove(id, adminToken)).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_SUCCESS);
    verify(await this.api.products.getById(id)).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.PRODUCT_NOT_FOUND);
    this.tracker.untrackProduct(id);
  }
}
