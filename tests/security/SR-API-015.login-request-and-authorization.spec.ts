import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { UserBuilder } from '../../src/builders/UserBuilder';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import { invalidLoginPayloads } from '../../src/data/invalidLoginPayloads';
import { createdSchema, loginSchema } from '../../src/schemas';
import { decodeToken } from '../../src/utils/jwt';

const PASSWORD = 'Secret#2026';

/** SR-API-015 - Login request validation and Authorization header format enforcement. */
test.describe('SR-API-015 Login request and authorization security', () => {
  test(`SR-API-015 Login validation, strict Bearer format, token lifecycle ${TAG.REGRESSION} ${TAG.SECURITY} @automatable @data-driven`, async ({
    api, tracker,
  }) => {
    const customer = new UserBuilder().asCustomer().withPassword(PASSWORD).build();
    let customerId = '';
    let firstToken = '';
    let secondToken = '';

    await test.step('1. Register customer and verify successful login contract and JWT identity', async () => {
      const registered = await api.users.create(customer);
      if (registered.status === HTTP.CREATED) {
        customerId = registered.body._id;
        tracker.trackUserId(customerId);
      }
      verify(registered).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS).matchesSchema(createdSchema);

      const login = await api.auth.login(customer.email, PASSWORD);
      verify(login).hasStatus(HTTP.OK).hasMessage(MSG.LOGIN_SUCCESS).matchesSchema(loginSchema);
      expect(decodeToken(login.body.authorization).email).toBe(customer.email);
      firstToken = login.body.authorization;
    });

    await test.step('2. Data-driven login body validation returns each exact field-error object', async () => {
      for (const invalidCase of invalidLoginPayloads(customer.email)) {
        await test.step(`invalid login body: ${invalidCase.name}`, async () => {
          const response = await api.auth.loginRaw(invalidCase.body);
          verify(response).hasStatus(HTTP.BAD_REQUEST);
          expect(response.body).toEqual(invalidCase.expected);
        });
      }
    });

    await test.step('3. Wrong-case, leading-space, and unknown-email credentials are rejected', async () => {
      const wrongCredentials = [
        { email: customer.email, password: 'secret#2026' },
        { email: customer.email, password: ' Secret#2026' },
        { email: `nobody.${customer.email}`, password: PASSWORD },
      ];
      for (const credentials of wrongCredentials) {
        verify(await api.auth.login(credentials.email, credentials.password))
          .hasStatus(HTTP.UNAUTHORIZED)
          .hasMessage(MSG.LOGIN_FAIL);
      }
    });

    await test.step('4. GET /login is rejected with the method-specific message', async () => {
      const response = await api.auth.getLogin();
      verify(response).hasStatus(405);
      expect((response.body as { message: string }).message).toMatch(/^Não é possível realizar GET em \/login/);
    });

    await test.step('5. Malformed Authorization headers are rejected on cart cancellation', async () => {
      const jwt = firstToken.slice('Bearer '.length);
      const malformedHeaders = [jwt, `bearer ${jwt}`, 'Bearer', `Bearer  ${jwt}`];
      for (const header of malformedHeaders) {
        await test.step(`reject Authorization value: ${JSON.stringify(header.slice(0, 12))}`, async () => {
          verify(await api.carts.cancel(header))
            .hasStatus(HTTP.UNAUTHORIZED)
            .hasMessage(MSG.INVALID_TOKEN);
        });
      }
    });

    await test.step('6. Correct Bearer token reaches cart cancellation successfully', async () => {
      verify(await api.carts.cancel(firstToken)).hasStatus(HTTP.OK).hasMessage(MSG.NO_CART);
    });

    await test.step('7. After at least one second, obtain a distinct second token and verify both tokens', async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const secondLogin = await api.auth.login(customer.email, PASSWORD);
      verify(secondLogin).hasStatus(HTTP.OK).hasMessage(MSG.LOGIN_SUCCESS).matchesSchema(loginSchema);
      secondToken = secondLogin.body.authorization;
      expect(secondToken).not.toBe(firstToken);

      verify(await api.carts.cancel(firstToken)).hasStatus(HTTP.OK).hasMessage(MSG.NO_CART);
      verify(await api.carts.cancel(secondToken)).hasStatus(HTTP.OK).hasMessage(MSG.NO_CART);
    });

    await test.step('8. Delete customer; credentials and the second token are invalidated', async () => {
      const deleted = await api.users.remove(customerId);
      verify(deleted).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_SUCCESS);
      tracker.untrackUser(customerId);

      verify(await api.auth.login(customer.email, PASSWORD))
        .hasStatus(HTTP.UNAUTHORIZED)
        .hasMessage(MSG.LOGIN_FAIL);
      verify(await api.carts.cancel(secondToken))
        .hasStatus(HTTP.UNAUTHORIZED)
        .hasMessage(MSG.INVALID_TOKEN);
    });
  });
});
