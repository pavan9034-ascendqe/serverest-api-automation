import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import { nonExistingId } from '../../src/utils/random';
import type { Product } from '../../src/api';

/**
 * SR-API-004 - Cart business rules, referential integrity, and unit-price snapshot.
 * Requirement: SR-REQ-CART-01..04
 */
test.describe('SR-API-004 Carts', () => {
  test(`SR-API-004 Cart rules protect linked users and products and keep the price snapshot ${TAG.REGRESSION} ${TAG.NEGATIVE}`, async ({
    api, accounts, admin, customer, inventory, checkout,
  }) => {
    let laptop: Product, bag: Product;
    let cartId = '';

    await test.step('1. Admin creates a laptop (price 3000, stock 4) and a bag (price 200, stock 10)', async () => {
      laptop = await inventory.createProduct(admin.token, new ProductBuilder().withPrice(3000).withStock(4).build());
      bag = await inventory.createProduct(admin.token, new ProductBuilder().withPrice(200).withStock(10).build());
    });

    await test.step('2. Invalid carts are rejected without touching stock', async () => {
      await checkout.expectCartRejected(customer,
        [{ idProduto: laptop._id, quantidade: 1 }, { idProduto: laptop._id, quantidade: 1 }],
        MSG.CART_WITH_DUPLICATE_PRODUCT);
      await checkout.expectCartRejected(customer, [{ idProduto: nonExistingId(), quantidade: 1 }], MSG.PRODUCT_NOT_FOUND);
      verify(await api.carts.create([{ idProduto: laptop._id, quantidade: 0 }], customer.token)).hasStatus(HTTP.BAD_REQUEST);
      verify(await api.carts.create([], customer.token)).hasStatus(HTTP.BAD_REQUEST);
      await inventory.expectStock(laptop._id, 4);
    });

    await test.step('3. Customer creates a valid cart: laptop x1, bag x2 (total 3400)', async () => {
      cartId = await checkout.createCart(customer, [
        { idProduto: laptop._id, quantidade: 1 },
        { idProduto: bag._id, quantidade: 2 },
      ]);
      const cart = await checkout.expectCart(cartId, customer, [{ product: laptop, quantity: 1 }, { product: bag, quantity: 2 }]);
      expect(cart.precoTotal).toBe(3400);
    });

    await test.step('4. One cart per user: a second cart is rejected', async () => {
      await checkout.expectCartRejected(customer, [{ idProduto: bag._id, quantidade: 1 }], MSG.LIMIT_JUST_ONE_CART);
    });

    await test.step('5. Product in a cart cannot be deleted; response points to the blocking cart', async () => {
      const res = await api.products.remove(laptop._id, admin.token);
      verify(res).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.DELETE_PRODUCT_WITH_CART);
      expect(res.body.idCarrinhos).toEqual([cartId]);
    });

    await test.step('6. User with a cart cannot be deleted; response points to the blocking cart', async () => {
      const res = await api.users.remove(customer.id);
      verify(res).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.DELETE_USER_WITH_CART);
      expect(res.body.idCarrinho).toBe(cartId);
    });

    await test.step('7. Admin raises the laptop price 3000 -> 3500 while it sits in the cart', async () => {
      laptop = await inventory.updateProduct(admin.token, laptop, { preco: 3500 });
      expect((await inventory.getProduct(laptop._id)).preco).toBe(3500);
    });

    await test.step('8. Cart keeps the price snapshot: unit price 3000 and total 3400 unchanged', async () => {
      await checkout.expectCart(cartId, customer, [
        { product: { _id: laptop._id, preco: 3000 }, quantity: 1 },
        { product: bag, quantity: 2 },
      ]);
    });

    await test.step('9. Renaming the bag to an existing product name is rejected', async () => {
      verify(await api.products.update(bag._id, { ...bag, _id: undefined, nome: laptop.nome } as never, admin.token))
        .hasStatus(HTTP.BAD_REQUEST)
        .hasMessage(MSG.NAME_ALREADY_USED);
    });

    await test.step('10. A new customer pays the NEW price for the same laptop', async () => {
      const newcomer = await accounts.createCustomer();
      const newCartId = await checkout.createCart(newcomer, [{ idProduto: laptop._id, quantidade: 1 }]);
      const cart = await checkout.expectCart(newCartId, newcomer, [{ product: laptop, quantity: 1 }]);
      expect(cart.precoTotal).toBe(3500);
      await checkout.cancelPurchase(newcomer);
      await inventory.expectStock(laptop._id, 3);
    });

    await test.step('11. Customer completes the purchase; stock reflects the sale (laptop 3, bag 8)', async () => {
      await checkout.completePurchase(customer);
      await checkout.expectCartGone(cartId);
      await inventory.expectStock(laptop._id, 3);
      await inventory.expectStock(bag._id, 8);
    });

    await test.step('12. With no cart left, the product and the user can now be deleted', async () => {
      await inventory.deleteAndVerify(admin.token, laptop._id);
      await inventory.deleteAndVerify(admin.token, bag._id);
      verify(await api.users.remove(customer.id)).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_SUCCESS);
    });
  });
});
