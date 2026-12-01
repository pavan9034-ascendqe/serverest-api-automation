import { BaseApiClient } from '../core/BaseApiClient';
import { ENDPOINTS } from '../constants/endpoints';
import type { CreatedResponse, MessageResponse, Product, ProductList, ProductPayload } from './models';

export class ProductsApi extends BaseApiClient {
  list(query?: Record<string, string | number>) {
    return this.get<ProductList>(ENDPOINTS.PRODUCTS, { query });
  }
  getById(id: string, retryRateLimit = true) {
    return this.get<Product & MessageResponse>(ENDPOINTS.PRODUCT_BY_ID(id), { retryRateLimit });
  }
  create(product: Partial<ProductPayload>, token?: string, retryRateLimit = true) {
    return this.post<CreatedResponse>(ENDPOINTS.PRODUCTS, { body: product, token, retryRateLimit });
  }
  update(id: string, product: Partial<ProductPayload>, token?: string, retryRateLimit = true) {
    return this.put<CreatedResponse>(ENDPOINTS.PRODUCT_BY_ID(id), { body: product, token, retryRateLimit });
  }
  remove(id: string, token?: string, retryRateLimit = true) {
    return this.delete<MessageResponse & { idCarrinhos?: string[] }>(ENDPOINTS.PRODUCT_BY_ID(id), { token, retryRateLimit });
  }
}
