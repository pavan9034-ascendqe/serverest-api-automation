import { BaseApiClient } from '../core/BaseApiClient';
import { ENDPOINTS } from '../constants/endpoints';
import type { Cart, CartItemPayload, CartList, CreatedResponse, MessageResponse } from './models';

export class CartsApi extends BaseApiClient {
  list(query?: Record<string, string | number>) {
    return this.get<CartList>(ENDPOINTS.CARTS, { query });
  }
  getById(id: string) {
    return this.get<Cart & MessageResponse>(ENDPOINTS.CART_BY_ID(id));
  }
  create(items: CartItemPayload[], token?: string) {
    return this.post<CreatedResponse>(ENDPOINTS.CARTS, { body: { produtos: items }, token });
  }
  createRaw(body: unknown, token?: string) {
    return this.post<CreatedResponse>(ENDPOINTS.CARTS, { body, token });
  }
  /** Completes the purchase: cart is deleted, stock stays deducted. */
  complete(token?: string) {
    return this.delete<MessageResponse>(ENDPOINTS.CART_COMPLETE, { token });
  }
  /** Cancels the purchase: cart is deleted, stock is restored. */
  cancel(token?: string) {
    return this.delete<MessageResponse>(ENDPOINTS.CART_CANCEL, { token });
  }
}
