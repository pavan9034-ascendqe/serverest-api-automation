import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { UserBuilder } from '../../src/builders/UserBuilder';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import type { Session } from '../../src/services/AccountService';
import { loginSchema } from '../../src/schemas';
import { decodeToken } from '../../src/utils/jwt';

/** SR-API-006: verify JWT expiry at real elapsed-time boundaries on the live server. */
test.describe('SR-API-006 JWT expiry', () => {
  test(`SR-API-006 JWT expires after 600 seconds on protected routes while public routes remain accessible ${TAG.SECURITY} ${TAG.REGRESSION}`, async ({
    api, accounts, checkout, inventory, tracker,
  }) => {
    test.setTimeout(15 * 60 * 1000);

    const user = new UserBuilder().asAdmin().build();
    let userId = '';
    let firstProductId = '';
    let secondProductId = '';
    let authorization = '';
    let issuedAtMs = 0;
    let jwtExpiryAtMs = 0;
    const waitUntil = async (targetMs: number): Promise<void> => {
      const remaining = targetMs - Date.now();
      if (remaining > 0) await new Promise<void>((resolve) => setTimeout(resolve, remaining));
    };

    await test.step('Register a unique administrator and obtain its JWT', async () => {
      userId = await accounts.register(user);
      const login = await api.auth.login(user.email, user.password);
      verify(login).hasStatus(HTTP.OK).hasMessage(MSG.LOGIN_SUCCESS).matchesSchema(loginSchema);
      authorization = login.body.authorization;

      const payload = decodeToken(authorization);
      expect(payload).toHaveProperty('email', user.email);
      expect(payload).toHaveProperty('password', user.password);
      expect(payload).toHaveProperty('iat');
      expect(payload).toHaveProperty('exp');
      expect(payload.exp - payload.iat).toBe(600);
      // Security finding: the decoded JWT payload exposes the password in clear text.
      test.info().annotations.push({
        type: 'security-finding',
        description: 'JWT payload exposes the user password in clear text.',
      });

      issuedAtMs = payload.iat * 1000;
      jwtExpiryAtMs = payload.exp * 1000;
      const session: Session = { id: userId, user, token: authorization };
      tracker.untrackUser(userId);
      tracker.trackSession(session);
    });

    await test.step('At T0+1 minute, create a product with the valid token', async () => {
      await waitUntil(issuedAtMs + 60_000);
      const product = await inventory.createProduct(authorization, new ProductBuilder().withStock(5).build());
      firstProductId = product._id;
      expect(firstProductId).toMatch(/^[a-zA-Z0-9]{16}$/);
    });

    await test.step('At T0+9 minutes 30 seconds, create and cancel a cart while the token remains valid', async () => {
      await waitUntil(issuedAtMs + 570_000);
      const initialStock = await inventory.getStock(firstProductId);
      const cartId = await checkout.createCart(
        { id: userId, user, token: authorization },
        [{ idProduto: firstProductId, quantidade: 1 }],
      );
      expect(cartId).toMatch(/^[a-zA-Z0-9]{16}$/);
      await inventory.expectStock(firstProductId, initialStock - 1);

      await checkout.cancelPurchase({ id: userId, user, token: authorization });
      await inventory.expectStock(firstProductId, initialStock);
    });

    await test.step('At T0+10 minutes 30 seconds, expired authorization is rejected on protected routes but ignored by public GET', async () => {
      await waitUntil(issuedAtMs + 630_000);
      expect(Date.now()).toBeGreaterThanOrEqual(jwtExpiryAtMs);

      const expiredProductAttempt = await api.products.create(new ProductBuilder().build(), authorization);
      verify(expiredProductAttempt).hasStatus(HTTP.UNAUTHORIZED).hasMessage(MSG.INVALID_TOKEN);

      verify(await api.carts.cancel(authorization))
        .hasStatus(HTTP.UNAUTHORIZED)
        .hasMessage(MSG.INVALID_TOKEN);

      verify(await api.products.list(undefined, authorization)).hasStatus(HTTP.OK);
    });

    await test.step('Log in again, create a product with the new token, and clean up created resources', async () => {
      const renewedLogin = await api.auth.login(user.email, user.password);
      verify(renewedLogin).hasStatus(HTTP.OK).hasMessage(MSG.LOGIN_SUCCESS).matchesSchema(loginSchema);
      const renewedAuthorization = renewedLogin.body.authorization;

      const product = await inventory.createProduct(renewedAuthorization, new ProductBuilder().build());
      secondProductId = product._id;
      expect(secondProductId).toMatch(/^[a-zA-Z0-9]{16}$/);

      await inventory.deleteAndVerify(renewedAuthorization, firstProductId);
      firstProductId = '';
      await inventory.deleteAndVerify(renewedAuthorization, secondProductId);
      secondProductId = '';

      await accounts.deleteAndVerify({ id: userId, user, token: renewedAuthorization });
      userId = '';
    });
  });
});
