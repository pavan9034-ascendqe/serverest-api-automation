import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { UserBuilder } from '../../src/builders/UserBuilder';
import { uniqueSuffix } from '../../src/utils/random';
import type { Session } from '../../src/services/AccountService';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import { cartSchema, listSchema } from '../../src/schemas';
import type { Product } from '../../src/api';

const MAX_SAFE_INTEGER = 9007199254740991;
const MAX_TOTAL_ERROR = 'precoTotal ou quantidadeTotal do carrinho não pode passar de 9007199254740991';

test.describe('SR-API-013 Cart totals, filters and numeric limits', () => {
  test(`SR-API-013 Cart totals, filters, cancellation and numeric boundaries ${TAG.REGRESSION} ${TAG.NEGATIVE} @automatable @boundary @calculation`, async ({
    api, accounts, inventory, checkout,
  }) => {
    let admin: Session;
    let customer: Session;
    let pen: Product;
    let notebook: Product;
    let bag: Product;
    let max: Product;
    let cartId = '';
    const uniqueTag = `TAG${uniqueSuffix()}`;

    await test.step('Prepare unique admin and customer accounts with tagged names and emails', async () => {
      admin = await accounts.createSession(new UserBuilder().asAdmin().withName(`Admin ${uniqueTag}`).withEmail(`admin.${uniqueTag}@sdet-test.com`).build());
      customer = await accounts.createSession(new UserBuilder().asCustomer().withName(`Customer ${uniqueTag}`).withEmail(`customer.${uniqueTag}@sdet-test.com`).build());
    });

    await test.step('1. Admin creates four uniquely named products with specified prices and stock', async () => {
      pen = await inventory.createProduct(admin.token, new ProductBuilder().withName(`Pen ${uniqueTag}`).withPrice(15).withStock(100).build());
      notebook = await inventory.createProduct(admin.token, new ProductBuilder().withName(`Notebook ${uniqueTag}`).withPrice(120).withStock(50).build());
      bag = await inventory.createProduct(admin.token, new ProductBuilder().withName(`Bag ${uniqueTag}`).withPrice(899).withStock(10).build());
      max = await inventory.createProduct(admin.token, new ProductBuilder().withName(`Max ${uniqueTag}`).withPrice(MAX_SAFE_INTEGER).withStock(5).build());
    });

    await test.step('2. Customer starts without a cart and creates the three-product cart', async () => {
      expect((await checkout.cartsOfUser(customer))).toHaveLength(0);
      cartId = await checkout.createCart(customer, [
        { idProduto: pen._id, quantidade: 4 },
        { idProduto: notebook._id, quantidade: 3 },
        { idProduto: bag._id, quantidade: 2 },
      ]);
    });

    await test.step('3. Cart schema, owner, line prices and calculated totals equal the expected values', async () => {
      const cartResponse = await api.carts.getById(cartId);
      verify(cartResponse).hasStatus(HTTP.OK).matchesSchema(cartSchema);
      const cart = await checkout.expectCart(cartId, customer, [
        { product: pen, quantity: 4 },
        { product: notebook, quantity: 3 },
        { product: bag, quantity: 2 },
      ]);
      expect(cart.precoTotal).toBe(2218);
      expect(cart.quantidadeTotal).toBe(9);
    });

    await test.step('4. Cart filters by customer and total, customer and quantity, and cart ID each return exactly this cart', async () => {
      for (const query of [
        { idUsuario: customer.id, precoTotal: 2218 },
        { idUsuario: customer.id, quantidadeTotal: 9 },
        { _id: cartId },
      ]) {
        const response = await api.carts.list(query);
        verify(response).hasStatus(HTTP.OK).matchesSchema(listSchema('carrinhos', cartSchema));
        expect(response.body.quantidade).toBe(1);
        expect(response.body.carrinhos.map((cart) => cart._id)).toEqual([cartId]);
      }
    });

    await test.step('5. Wrong numeric total returns an empty result and nonnumeric total returns the exact validation error', async () => {
      const wrongTotal = await api.carts.list({ idUsuario: customer.id, precoTotal: 2219 });
      verify(wrongTotal).hasStatus(HTTP.OK);
      expect(wrongTotal.body).toEqual({ quantidade: 0, carrinhos: [] });

      const invalidTotal = await api.carts.list({ idUsuario: customer.id, precoTotal: 'abc' });
      verify(invalidTotal).hasStatus(HTTP.BAD_REQUEST);
      expect(invalidTotal.body).toEqual({ precoTotal: 'precoTotal deve ser um número' });
    });

    await test.step('6. Customer cancels the cart and product stocks are restored', async () => {
      await checkout.cancelPurchase(customer);
      await checkout.expectCartGone(cartId);
      await inventory.expectStock(pen._id, 100);
      await inventory.expectStock(notebook._id, 50);
      await inventory.expectStock(bag._id, 10);
    });

    await test.step('7. Fractional quantity, missing produtos, and unknown product ID return their exact errors', async () => {
      const fractional = await api.carts.create([{ idProduto: pen._id, quantidade: 1.5 }], customer.token);
      verify(fractional).hasStatus(HTTP.BAD_REQUEST);
      expect(fractional.body).toEqual({ 'produtos[0].quantidade': 'produtos[0].quantidade deve ser um inteiro' });

      const missingProducts = await api.carts.createRaw({}, customer.token);
      verify(missingProducts).hasStatus(HTTP.BAD_REQUEST);
      expect(missingProducts.body).toEqual({ produtos: 'produtos é obrigatório' });

      const unknownProduct = await api.carts.create([{ idProduto: 'abc', quantidade: 1 }], customer.token);
      verify(unknownProduct).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.PRODUCT_NOT_FOUND);
    });

    await test.step('8. A cart totaling exactly the maximum safe integer is accepted and cancellation restores Max stock', async () => {
      const maxCartId = await checkout.createCart(customer, [{ idProduto: max._id, quantidade: 1 }]);
      const maxCart = await checkout.expectCart(maxCartId, customer, [{ product: max, quantity: 1 }]);
      expect(maxCart.precoTotal).toBe(MAX_SAFE_INTEGER);
      await checkout.cancelPurchase(customer);
      await inventory.expectStock(max._id, 5);
    });

    await test.step('9. A single product quantity that exceeds the maximum total is rejected', async () => {
      const response = await api.carts.create([{ idProduto: max._id, quantidade: 2 }], customer.token);
      verify(response).hasStatus(HTTP.BAD_REQUEST).hasMessage(MAX_TOTAL_ERROR);
    });

    await test.step('10. An over-limit multi-product cart is rejected atomically without stock deduction or a cart', async () => {
      const response = await api.carts.create([
        { idProduto: max._id, quantidade: 1 },
        { idProduto: pen._id, quantidade: 1 },
      ], customer.token);
      verify(response).hasStatus(HTTP.BAD_REQUEST).hasMessage(MAX_TOTAL_ERROR);
      await inventory.expectStock(max._id, 5);
      await inventory.expectStock(pen._id, 100);
      expect(await checkout.cartsOfUser(customer)).toHaveLength(0);
    });

    await test.step('11. Malformed cart ID returns the exact ID validation error', async () => {
      const response = await api.carts.getById('abc');
      verify(response).hasStatus(HTTP.BAD_REQUEST);
      expect(response.body).toEqual({ id: 'id deve ter exatamente 16 caracteres alfanuméricos' });
    });

    await test.step('12. Admin deletes each test product and verifies it no longer exists', async () => {
      for (const product of [pen, notebook, bag, max]) {
        await inventory.deleteAndVerify(admin.token, product._id);
      }
    });
  });
});
