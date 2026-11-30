import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import { loginSchema } from '../../src/schemas';
import { decodeToken, forgePayload, tamperSignature } from '../../src/utils/jwt';
import { nonExistingId } from '../../src/utils/random';
import type { Product } from '../../src/api';
import type { ApiResponse } from '../../src/core/ApiResponse';

/**
 * SR-API-003 - Role-based access control and token/session integrity on admin-only product routes.
 * Requirement: SR-REQ-SEC-01 (admin-only writes), SR-REQ-SEC-02 (token validity)
 */
test.describe('SR-API-003 Security', () => {
  test(`SR-API-003 Admin-only routes enforce role and token integrity across role and password changes ${TAG.SECURITY} ${TAG.REGRESSION}`, async ({
    api, accounts, admin, customer, inventory,
  }) => {
    let product: Product;

    await test.step('1. Login response contract: Bearer JWT carrying the user email, 600 s lifetime', async () => {
      const res = await api.auth.login(customer.user.email, customer.user.password);
      verify(res).hasStatus(HTTP.OK).matchesSchema(loginSchema).respondsWithinSla();
      const payload = decodeToken(res.body.authorization);
      expect(payload.email).toBe(customer.user.email);
      expect(payload.exp - payload.iat).toBe(600);
    });

    await test.step('2. Admin creates the target product', async () => {
      product = await inventory.createProduct(admin.token);
    });

    // Access matrix: every caller x every admin-only operation.
    const callers = () => [
      { who: 'customer', token: customer.token, status: HTTP.FORBIDDEN, message: MSG.REQUIRED_ADMIN },
      { who: 'no token', token: undefined, status: HTTP.UNAUTHORIZED, message: MSG.INVALID_TOKEN },
      { who: 'non-Bearer scheme', token: admin.token.replace('Bearer', 'Token'), status: HTTP.UNAUTHORIZED, message: MSG.INVALID_TOKEN },
      { who: 'tampered signature', token: tamperSignature(admin.token), status: HTTP.UNAUTHORIZED, message: MSG.INVALID_TOKEN },
      { who: 'forged payload (customer -> admin email)', token: forgePayload(customer.token, { email: admin.user.email, password: admin.user.password }), status: HTTP.UNAUTHORIZED, message: MSG.INVALID_TOKEN },
    ];

    await test.step('3. Access matrix: 5 unauthorised callers x POST/PUT/DELETE are all refused', async () => {
      for (const c of callers()) {
        const ops: ApiResponse<unknown>[] = [
          await api.products.create(new ProductBuilder().build(), c.token),
          await api.products.update(product._id, { ...product, _id: undefined } as never, c.token),
          await api.products.remove(product._id, c.token),
        ];
        for (const res of ops) {
          await test.info().attach(`matrix-${c.who}-${res.method}`, { body: `${res.status}` });
          verify(res).hasStatus(c.status).hasMessage(c.message);
        }
      }
    });

    await test.step('4. The product was not modified or deleted by any refused call', async () => {
      const current = await inventory.getProduct(product._id);
      expect(current).toMatchObject({ nome: product.nome, preco: product.preco, quantidade: product.quantidade });
    });

    await test.step('5. Promote the customer to admin: the EXISTING token gains admin rights immediately', async () => {
      await accounts.setRole(customer, true);
      await accounts.expectRole(customer, true);
      const res = await api.products.create(new ProductBuilder().build(), customer.token);
      verify(res).hasStatus(HTTP.CREATED);
      await inventory.deleteAndVerify(customer.token, res.body._id);
    });

    await test.step('6. Demote back to customer: the same token loses admin rights immediately (403)', async () => {
      await accounts.setRole(customer, false);
      verify(await api.products.create(new ProductBuilder().build(), customer.token))
        .hasStatus(HTTP.FORBIDDEN)
        .hasMessage(MSG.REQUIRED_ADMIN);
    });

    await test.step('7. Password change revokes the old token (401) on a protected route', async () => {
      const oldToken = await accounts.changePassword(customer, `N3w-${Date.now()}`);
      verify(await api.carts.cancel(oldToken)).hasStatus(HTTP.UNAUTHORIZED).hasMessage(MSG.INVALID_TOKEN);
    });

    await test.step('8. Old password is rejected at login; new password works', async () => {
      verify(await api.auth.login(customer.user.email, 'definitely-the-old-one')).hasStatus(HTTP.UNAUTHORIZED).hasMessage(MSG.LOGIN_FAIL);
      await accounts.relogin(customer);
      verify(await api.carts.cancel(customer.token)).hasStatus(HTTP.OK).hasMessage(MSG.NO_CART);
    });

    await test.step('9. Token of a deleted admin is rejected (user no longer exists)', async () => {
      const temp = await accounts.createAdmin();
      await accounts.deleteAndVerify(temp);
      verify(await api.products.create(new ProductBuilder().build(), temp.token))
        .hasStatus(HTTP.UNAUTHORIZED)
        .hasMessage(MSG.INVALID_TOKEN);
    });

    await test.step('10. Unknown product ID with a valid admin token: DELETE removes nothing (200, not 500)', async () => {
      verify(await api.products.remove(nonExistingId(), admin.token)).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_NONE);
    });

    await test.step('11. Public read routes stay open without a token', async () => {
      verify(await api.products.getById(product._id)).hasStatus(HTTP.OK);
      verify(await api.users.getById(admin.id)).hasStatus(HTTP.OK);
    });
  });
});
