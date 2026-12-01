import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { UserBuilder } from '../../src/builders/UserBuilder';
import type { Product } from '../../src/api';
import type { Session } from '../../src/services/AccountService';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import { uniqueSuffix } from '../../src/utils/random';

/** SR-API-014 — email and role changes preserve cart linkage and revoke prior tokens. */
test.describe('SR-API-014 Account email and role changes with an open cart', () => {
  test(`SR-API-014 Changing account email and role while a cart is open keeps the cart and revokes old tokens ${TAG.REGRESSION} ${TAG.SECURITY} @automatable @integration @session`, async ({
    api, accounts, inventory, checkout, tracker,
  }) => {
    const tag = `SRAPI014-${uniqueSuffix()}`;
    const oldEmail = `${tag}.customer@sdet-test.com`;
    const newEmail = `${tag}.updated@sdet-test.com`;
    let admin: Session;
    let customer: Session;
    let product: Product;
    let cartId = '';
    let temporaryUser: Session;
    let promotedProductId = '';

    await test.step('1. Create tagged admin and customer accounts and a product priced at 300 with stock 10', async () => {
      admin = await accounts.createSession(new UserBuilder()
        .asAdmin()
        .withName(`SR-API-014 Admin ${tag}`)
        .withEmail(`${tag}.admin@sdet-test.com`)
        .build());
      customer = await accounts.createSession(new UserBuilder()
        .asCustomer()
        .withName(`SR-API-014 Customer ${tag}`)
        .withEmail(oldEmail)
        .build());
      product = await inventory.createProduct(admin.token, new ProductBuilder()
        .withName(`SR-API-014 Product ${tag}`)
        .withPrice(300)
        .withStock(10)
        .build());
      await inventory.expectStock(product._id, 10);
    });

    await test.step('2. Customer creates a cart with two units and stock becomes 8', async () => {
      cartId = await checkout.createCart(customer, [{ idProduto: product._id, quantidade: 2 }]);
      await checkout.expectCart(cartId, customer, [{ product, quantity: 2 }]);
      await inventory.expectStock(product._id, 8);
    });

    let oldToken = '';
    await test.step('3. Change the customer email while preserving their other account fields', async () => {
      oldToken = customer.token;
      const updatedUser = { ...customer.user, email: newEmail };
      verify(await api.users.update(customer.id, updatedUser))
        .hasStatus(HTTP.OK)
        .hasMessage(MSG.PUT_SUCCESS);
      customer.user = updatedUser;
    });

    await test.step('4. The old token cannot complete checkout; the open cart and stock remain unchanged', async () => {
      verify(await api.carts.complete(oldToken))
        .hasStatus(HTTP.UNAUTHORIZED)
        .hasMessage(MSG.INVALID_TOKEN);
      verify(await api.carts.getById(cartId)).hasStatus(HTTP.OK);
      await checkout.expectCart(cartId, customer, [{ product, quantity: 2 }]);
      await inventory.expectStock(product._id, 8);
    });

    await test.step('5. The old email is rejected and the new email logs in with a fresh token', async () => {
      verify(await api.auth.login(oldEmail, customer.user.password))
        .hasStatus(HTTP.UNAUTHORIZED)
        .hasMessage(MSG.LOGIN_FAIL);
      const login = await api.auth.login(newEmail, customer.user.password);
      verify(login).hasStatus(HTTP.OK).hasMessage(MSG.LOGIN_SUCCESS);
      expect(login.body.authorization).not.toBe(oldToken);
      customer.token = login.body.authorization;
    });

    await test.step('6. The cart remains linked to the same user ID and the user filter returns exactly that cart', async () => {
      const cart = await api.carts.getById(cartId);
      verify(cart).hasStatus(HTTP.OK);
      expect(cart.body.idUsuario).toBe(customer.id);
      const filtered = await api.carts.list({ idUsuario: customer.id });
      verify(filtered).hasStatus(HTTP.OK);
      expect(filtered.body.carrinhos).toHaveLength(1);
      expect(filtered.body.carrinhos[0]._id).toBe(cartId);
      expect(filtered.body.carrinhos[0].idUsuario).toBe(customer.id);
    });

    await test.step('7. A second cart is refused without changing stock', async () => {
      await checkout.expectCartRejected(customer, [{ idProduto: product._id, quantidade: 1 }], MSG.LIMIT_JUST_ONE_CART);
      await inventory.expectStock(product._id, 8);
    });

    await test.step('8. Register a different tagged user with the customer’s former email', async () => {
      temporaryUser = await accounts.createSession(new UserBuilder()
        .asCustomer()
        .withName(`SR-API-014 Reclaimed Email ${tag}`)
        .withEmail(oldEmail)
        .withPassword(`${tag}-temporary-password`)
        .build());
      expect(temporaryUser.id).not.toBe(customer.id);
    });

    await test.step('9. Promote the customer to admin and prove the new token can create a product', async () => {
      await accounts.setRole(customer, true);
      await accounts.expectRole(customer, true);
      const promotedProduct = await inventory.createProduct(customer.token, new ProductBuilder()
        .withName(`SR-API-014 Promoted Product ${tag}`)
        .build());
      promotedProductId = promotedProduct._id;
      expect(promotedProduct._id).toMatch(/^[a-zA-Z0-9]{16}$/);
    });

    await test.step('10. Deleting the customer is blocked while their cart exists and identifies that cart', async () => {
      const deletion = await api.users.remove(customer.id);
      verify(deletion)
        .hasStatus(HTTP.BAD_REQUEST)
        .hasMessage(MSG.DELETE_USER_WITH_CART);
      expect(deletion.body.idCarrinho).toBe(cartId);
    });

    await test.step('11. Complete checkout with the new token; the cart is removed and stock remains 8', async () => {
      await checkout.completePurchase(customer);
      await checkout.expectCartGone(cartId);
      await inventory.expectStock(product._id, 8);
    });

    await test.step('12. Delete the customer after checkout and verify their account and login are gone', async () => {
      verify(await api.users.remove(customer.id))
        .hasStatus(HTTP.OK)
        .hasMessage(MSG.DELETE_SUCCESS);
      verify(await api.users.getById(customer.id))
        .hasStatus(HTTP.BAD_REQUEST)
        .hasMessage(MSG.USER_NOT_FOUND);
      verify(await api.auth.login(newEmail, customer.user.password))
        .hasStatus(HTTP.UNAUTHORIZED)
        .hasMessage(MSG.LOGIN_FAIL);
      tracker.untrackUser(customer.id);
    });

    await test.step('13. Remove every remaining record created by this scenario', async () => {
      await accounts.deleteAndVerify(temporaryUser);
      if (promotedProductId) await inventory.deleteAndVerify(admin.token, promotedProductId);
      await inventory.deleteAndVerify(admin.token, product._id);
    });
  });
});
