import { test, expect } from '../../src/fixtures';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import type { Product } from '../../src/api';
import type { Session } from '../../src/services/AccountService';

/**
 * SR-API-002 - Limited stock shared by three customers: depletion, rejection, cancel-restock, re-allocation.
 * Requirement: SR-REQ-INV-02 (stock deduction), SR-REQ-INV-03 (restock on cancel)
 */
test.describe('SR-API-002 Inventory', () => {
  test(`SR-API-002 Limited stock is allocated correctly across customers with cancel and complete ${TAG.REGRESSION}`, async ({
    accounts, admin, inventory, checkout,
  }) => {
    let item: Product, filler: Product;
    let alice: Session, bob: Session, carol: Session;

    await test.step('1. Admin creates a limited product (stock 5) and a filler product (stock 50)', async () => {
      item = await inventory.createProduct(admin.token, new ProductBuilder().withPrice(999).withStock(5).build());
      filler = await inventory.createProduct(admin.token, new ProductBuilder().withPrice(10).withStock(50).build());
    });

    await test.step('2. Three customers register and log in', async () => {
      [alice, bob, carol] = await Promise.all([accounts.createCustomer(), accounts.createCustomer(), accounts.createCustomer()]);
    });

    await test.step('3. Alice reserves 3 units -> stock 5 -> 2', async () => {
      await checkout.createCart(alice, [{ idProduto: item._id, quantidade: 3 }]);
      await inventory.expectStock(item._id, 2);
    });

    await test.step('4. Bob asks for 3 (only 2 left) -> rejected, stock unchanged', async () => {
      await checkout.expectCartRejected(bob, [{ idProduto: item._id, quantidade: 3 }], MSG.INSUFFICIENT_STOCK);
      await inventory.expectStock(item._id, 2);
    });

    await test.step('5. A mixed cart where only one line lacks stock is rejected as a whole (no partial deduction)', async () => {
      await checkout.expectCartRejected(
        bob,
        [
          { idProduto: filler._id, quantidade: 5 },
          { idProduto: item._id, quantidade: 3 },
        ],
        MSG.INSUFFICIENT_STOCK,
      );
      await inventory.expectStock(filler._id, 50);
      await inventory.expectStock(item._id, 2);
    });

    await test.step('6. Bob takes the last 2 units plus 5 fillers -> stock 0, fillers 45', async () => {
      await checkout.createCart(bob, [
        { idProduto: item._id, quantidade: 2 },
        { idProduto: filler._id, quantidade: 5 },
      ]);
      await inventory.expectStock(item._id, 0);
      await inventory.expectStock(filler._id, 45);
    });

    await test.step('7. Carol cannot buy even 1 unit while stock is 0', async () => {
      await checkout.expectCartRejected(carol, [{ idProduto: item._id, quantidade: 1 }], MSG.INSUFFICIENT_STOCK);
    });

    await test.step('8. Alice cancels -> her 3 units return (0 -> 3)', async () => {
      await checkout.cancelPurchase(alice);
      await inventory.expectStock(item._id, 3);
      expect(await checkout.cartsOfUser(alice)).toHaveLength(0);
    });

    await test.step('9. Carol now gets exactly the 3 released units -> stock 0', async () => {
      const cartId = await checkout.createCart(carol, [{ idProduto: item._id, quantidade: 3 }]);
      await checkout.expectCart(cartId, carol, [{ product: item, quantity: 3 }]);
      await inventory.expectStock(item._id, 0);
    });

    await test.step('10. Bob completes his purchase -> stock stays 0, fillers stay 45', async () => {
      await checkout.completePurchase(bob);
      await inventory.expectStock(item._id, 0);
      await inventory.expectStock(filler._id, 45);
    });

    await test.step('11. Carol cancels -> stock back to 3 (Bob\'s 2 are sold and never return)', async () => {
      await checkout.cancelPurchase(carol);
      await inventory.expectStock(item._id, 3);
    });

    await test.step('12. Final reconciliation: initial 5 = remaining 3 + sold 2; no carts left', async () => {
      const remaining = await inventory.getStock(item._id);
      const sold = 2;
      expect(remaining + sold).toBe(5);
      for (const s of [alice, bob, carol]) expect(await checkout.cartsOfUser(s)).toHaveLength(0);
    });
  });
});
