import { BaseApiClient } from '../core/BaseApiClient';
import { ENDPOINTS } from '../constants/endpoints';
import type { CreatedResponse, MessageResponse, Product, ProductList, ProductPayload } from './models';

export class ProductsApi extends BaseApiClient {
  list(query?: Record<string, string | number>, token?: string) {
    return this.get<ProductList>(ENDPOINTS.PRODUCTS, { query, token });
  }
  getById(id: string) {
    return this.get<Product & MessageResponse>(ENDPOINTS.PRODUCT_BY_ID(id));
  }
  create(product: Partial<ProductPayload>, token?: string) {
    return this.post<CreatedResponse>(ENDPOINTS.PRODUCTS, { body: product, token });
  }
  update(id: string, product: Partial<ProductPayload>, token?: string) {
    return this.put<CreatedResponse>(ENDPOINTS.PRODUCT_BY_ID(id), { body: product, token });
  }
  remove(id: string, token?: string) {
    return this.delete<MessageResponse & { idCarrinhos?: string[] }>(ENDPOINTS.PRODUCT_BY_ID(id), { token });
  }
}
