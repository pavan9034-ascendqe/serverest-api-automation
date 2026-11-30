import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import { listSchema, cartSchema } from '../../src/schemas';
import type { Product } from '../../src/api';

/**
 * SR-API-001 - End-to-end purchase with multi-product cart and stock reconciliation.
 * Requirement: SR-REQ-CHK-01 (checkout), SR-REQ-INV-02 (stock deduction)
 */
test.describe('SR-API-001 Checkout', () => {
  test(`SR-API-001 Complete purchase of a multi-product cart keeps stock deducted ${TAG.SMOKE} ${TAG.E2E} ${TAG.REGRESSION}`, async ({
    api, admin, customer, inventory, checkout,
  }) => {
    let keyboard: Product, mouse: Product, monitor: Product;
    let cartId = '';

    await test.step('1. Admin seeds three products with known price and stock', async () => {
      keyboard = await inventory.createProduct(admin.token, new ProductBuilder().withPrice(150).withStock(10).build());
      mouse = await inventory.createProduct(admin.token, new ProductBuilder().withPrice(75).withStock(6).build());
      monitor = await inventory.createProduct(admin.token, new ProductBuilder().withPrice(1200).withStock(2).build());
    });

    await test.step('2. Customer has no cart yet', async () => {
      expect(await checkout.cartsOfUser(customer)).toHaveLength(0);
    });

    await test.step('3. Customer creates a cart: keyboard x3, mouse x6 (whole stock), monitor x1', async () => {
      cartId = await checkout.createCart(customer, [
        { idProduto: keyboard._id, quantidade: 3 },
        { idProduto: mouse._id, quantidade: 6 },
        { idProduto: monitor._id, quantidade: 1 },
      ]);
    });

    await test.step('4. Cart lines, unit prices and totals are correct (3*150 + 6*75 + 1*1200 = 2100)', async () => {
      const cart = await checkout.expectCart(cartId, customer, [
        { product: keyboard, quantity: 3 },
        { product: mouse, quantity: 6 },
        { product: monitor, quantity: 1 },
      ]);
      expect(cart.precoTotal).toBe(2100);
      expect(cart.quantidadeTotal).toBe(10);
    });

    await test.step('5. Stock is deducted at cart creation: 10->7, 6->0, 2->1', async () => {
      await inventory.expectStock(keyboard._id, 7);
      await inventory.expectStock(mouse._id, 0);
      await inventory.expectStock(monitor._id, 1);
    });

    await test.step('6. Cart is listed under the customer (filter by idUsuario) and matches the list contract', async () => {
      const res = await api.carts.list({ idUsuario: customer.id });
      verify(res).hasStatus(HTTP.OK).matchesSchema(listSchema('carrinhos', cartSchema)).respondsWithinSla();
      expect(res.body.quantidade).toBe(1);
      expect(res.body.carrinhos[0]._id).toBe(cartId);
    });

    await test.step('7. Out-of-stock product (mouse = 0) cannot be bought by the admin', async () => {
      await checkout.expectCartRejected(admin, [{ idProduto: mouse._id, quantidade: 1 }], MSG.INSUFFICIENT_STOCK);
    });

    await test.step('8. Customer completes the purchase', async () => {
      await checkout.completePurchase(customer);
    });

    await test.step('9. Cart no longer exists and the customer has no carts', async () => {
      await checkout.expectCartGone(cartId);
      expect(await checkout.cartsOfUser(customer)).toHaveLength(0);
    });

    await test.step('10. Stock stays deducted after completion (no restock): 7 / 0 / 1', async () => {
      await inventory.expectStock(keyboard._id, 7);
      await inventory.expectStock(mouse._id, 0);
      await inventory.expectStock(monitor._id, 1);
    });

    await test.step('11. Completing again is idempotent: "no cart found" and stock unchanged', async () => {
      verify(await api.carts.complete(customer.token)).hasStatus(HTTP.OK).hasMessage(MSG.NO_CART);
      await inventory.expectStock(keyboard._id, 7);
    });

    await test.step('12. Customer can start a new cart after checkout (one-cart rule released)', async () => {
      const second = await checkout.createCart(customer, [{ idProduto: keyboard._id, quantidade: 7 }]);
      await checkout.expectCart(second, customer, [{ product: keyboard, quantity: 7 }]);
      await inventory.expectStock(keyboard._id, 0);
    });

    await test.step('13. Cancelling the second cart restores only its own quantity (0 -> 7)', async () => {
      await checkout.cancelPurchase(customer);
      await inventory.expectStock(keyboard._id, 7);
    });

    await test.step('14. Products are deletable once no cart references them', async () => {
      for (const p of [keyboard, mouse, monitor]) await inventory.deleteAndVerify(admin.token, p._id);
    });
  });
});
