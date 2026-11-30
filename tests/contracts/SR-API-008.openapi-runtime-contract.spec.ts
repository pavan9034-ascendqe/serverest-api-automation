import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { UserBuilder } from '../../src/builders/UserBuilder';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import { createdSchema, loginSchema, validationErrorSchema } from '../../src/schemas';
import { nonExistingId } from '../../src/utils/random';

/**
 * SR-API-008 - Automates reproducible runtime checks only. Reviewer judgment,
 * comparison of all 9 paths / 16 operations, and gap-report authoring/attachment remain manual.
 */
test.describe('SR-API-008 OpenAPI runtime contract checks', () => {
  test(`SR-API-008 Reproducible documented examples match runtime responses ${TAG.REGRESSION} ${TAG.NEGATIVE}`, async ({
    api, accounts, tracker, admin, customer, inventory, checkout,
  }) => {
    await test.step('1. Login example returns the documented LoginResponse contract', async () => {
      const response = await api.auth.login('fulano@qa.com', 'teste');
      verify(response).hasStatus(HTTP.OK).hasMessage(MSG.LOGIN_SUCCESS).matchesSchema(loginSchema);
    });

    await test.step('2. POST /usuarios reports each omitted required field', async () => {
      const completeUser = new UserBuilder().build();
      const requiredFields = ['nome', 'email', 'password', 'administrador'] as const;
      for (const field of requiredFields) {
        const payload: Record<string, unknown> = { ...completeUser };
        delete payload[field];
        const response = await api.users.create(payload);
        verify(response).hasStatus(HTTP.BAD_REQUEST).matchesSchema(validationErrorSchema).hasFieldError(field);
      }
    });

    await test.step('3. GET /usuarios/{id} reports the documented message for a nonexistent 16-character ID', async () => {
      const response = await api.users.getById(nonExistingId());
      verify(response).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.USER_NOT_FOUND);
    });

    await test.step('4. PUT /usuarios/{id} creates a user when the supplied ID is unknown', async () => {
      const requestedId = nonExistingId();
      const response = await api.users.update(requestedId, new UserBuilder().build());
      verify(response).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS).matchesSchema(createdSchema);
      expect(response.body._id).not.toBe(requestedId);
      tracker.trackUserId(response.body._id);
    });

    await test.step('5. POST /produtos reports unauthenticated and customer-token authorization errors', async () => {
      const product = new ProductBuilder().build();
      verify(await api.products.create(product))
        .hasStatus(HTTP.UNAUTHORIZED)
        .hasMessage(MSG.INVALID_TOKEN);
      verify(await api.products.create(product, customer.token))
        .hasStatus(HTTP.FORBIDDEN)
        .hasMessage(MSG.REQUIRED_ADMIN);
    });

    await test.step('6. DELETE /produtos/{id} identifies the cart that prevents deletion', async () => {
      const product = await inventory.createProduct(admin.token, new ProductBuilder().withStock(3).build());
      const cartOwner = await accounts.createCustomer();
      const cartId = await checkout.createCart(cartOwner, [{ idProduto: product._id, quantidade: 1 }]);
      const response = await api.products.remove(product._id, admin.token);
      verify(response).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.DELETE_PRODUCT_WITH_CART);
      expect(response.body.idCarrinhos).toEqual([cartId]);
    });

    await test.step('7. POST /carrinhos reproduces duplicate-product and second-cart examples', async () => {
      const product = await inventory.createProduct(admin.token, new ProductBuilder().withStock(5).build());
      const duplicateOwner = await accounts.createCustomer();
      const duplicateResponse = await api.carts.create([
        { idProduto: product._id, quantidade: 1 },
        { idProduto: product._id, quantidade: 1 },
      ], duplicateOwner.token);
      verify(duplicateResponse).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.CART_WITH_DUPLICATE_PRODUCT);

      const secondCartOwner = await accounts.createCustomer();
      await checkout.createCart(secondCartOwner, [{ idProduto: product._id, quantidade: 1 }]);
      const secondCartResponse = await api.carts.create([{ idProduto: product._id, quantidade: 1 }], secondCartOwner.token);
      verify(secondCartResponse).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.LIMIT_JUST_ONE_CART);
    });

    await test.step('8. POST /carrinhos reproduces unknown-product and insufficient-stock examples', async () => {
      const unknownProductOwner = await accounts.createCustomer();
      const unknownProductResponse = await api.carts.create([
        { idProduto: nonExistingId(), quantidade: 1 },
      ], unknownProductOwner.token);
      verify(unknownProductResponse).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.PRODUCT_NOT_FOUND);

      const limitedProduct = await inventory.createProduct(admin.token, new ProductBuilder().withStock(1).build());
      const insufficientStockOwner = await accounts.createCustomer();
      const insufficientStockResponse = await api.carts.create([
        { idProduto: limitedProduct._id, quantidade: 2 },
      ], insufficientStockOwner.token);
      verify(insufficientStockResponse).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.INSUFFICIENT_STOCK);
    });

    await test.step('9. POST /carrinhos rejects totals above Number.MAX_SAFE_INTEGER with the documented message', async () => {
      const expensiveProduct = await inventory.createProduct(
        admin.token,
        new ProductBuilder().withPrice(Number.MAX_SAFE_INTEGER).withStock(2).build(),
      );
      const totalOwner = await accounts.createCustomer();
      const response = await api.carts.create([
        { idProduto: expensiveProduct._id, quantidade: 2 },
      ], totalOwner.token);
      verify(response).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.CART_TOTAL_TOO_LARGE);
    });

    await test.step('10. POST /usuarios rejects a JSON body of approximately 2 MB with 413', async () => {
      const oversizedJson = JSON.stringify({
        ...new UserBuilder().build(),
        filler: 'x'.repeat(2 * 1024 * 1024),
      });
      const response = await api.users.create(oversizedJson, { 'Content-Type': 'application/json' });
      verify(response).hasStatus(HTTP.PAYLOAD_TOO_LARGE);
    });

    await test.step('11. POST /usuarios text/plain returns observed 400 (OpenAPI documents 415)', async () => {
      // The supplied OpenAPI context lists 415 for unsupported media type; this case specifies observed runtime status 400.
      const response = await api.users.create('plain text request body', { 'Content-Type': 'text/plain' });
      verify(response).hasStatus(HTTP.BAD_REQUEST);
    });
  });
});
