import { expect } from '@playwright/test';
import type { Cart, CartItemPayload, Product, ServeRestApi } from '../api';
import { verify } from '../assertions/ApiAssert';
import { HTTP } from '../constants/httpStatus';
import { MSG } from '../constants/messages';
import { cartSchema } from '../schemas';
import type { Session } from './AccountService';

export interface ExpectedLine {
  product: Pick<Product, '_id' | 'preco'>;
  quantity: number;
}

/** Business workflows for carts and checkout. */
export class CheckoutService {
  constructor(private readonly api: ServeRestApi) {}

  async createCart(session: Session, items: CartItemPayload[]): Promise<string> {
    const res = await this.api.carts.create(items, session.token);
    verify(res).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS);
    return res.body._id;
  }

  async getCart(cartId: string): Promise<Cart> {
    const res = await this.api.carts.getById(cartId);
    verify(res).hasStatus(HTTP.OK).matchesSchema(cartSchema);
    return res.body;
  }

  /** Verifies owner, each line's unit price snapshot, and both totals. */
  async expectCart(cartId: string, owner: Session, lines: ExpectedLine[]): Promise<Cart> {
    const cart = await this.getCart(cartId);
    expect(cart.idUsuario).toBe(owner.id);
    expect(cart.produtos).toHaveLength(lines.length);
    for (const line of lines) {
      expect(cart.produtos).toContainEqual({
        idProduto: line.product._id,
        quantidade: line.quantity,
        precoUnitario: line.product.preco,
      });
    }
    expect(cart.quantidadeTotal).toBe(lines.reduce((sum, l) => sum + l.quantity, 0));
    expect(cart.precoTotal).toBe(lines.reduce((sum, l) => sum + l.quantity * l.product.preco, 0));
    return cart;
  }

  async expectCartGone(cartId: string): Promise<void> {
    verify(await this.api.carts.getById(cartId)).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.CART_NOT_FOUND);
  }

  async completePurchase(session: Session): Promise<void> {
    verify(await this.api.carts.complete(session.token)).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_SUCCESS);
  }

  async cancelPurchase(session: Session): Promise<void> {
    verify(await this.api.carts.cancel(session.token))
      .hasStatus(HTTP.OK)
      .hasMessage(`${MSG.DELETE_SUCCESS}. ${MSG.REPLENISHED_STOCK}`);
  }

  async expectCartRejected(session: Session, items: CartItemPayload[], message: string): Promise<void> {
    verify(await this.api.carts.create(items, session.token)).hasStatus(HTTP.BAD_REQUEST).hasMessage(message);
  }

  async cartsOfUser(session: Session): Promise<Cart[]> {
    const res = await this.api.carts.list({ idUsuario: session.id });
    verify(res).hasStatus(HTTP.OK);
    return res.body.carrinhos;
  }
}
