import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { UserBuilder } from '../../src/builders/UserBuilder';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import { INVALID_USER_PAYLOADS } from '../../src/data/invalidPayloads';
import { createdSchema, listSchema, userSchema, validationErrorSchema } from '../../src/schemas';
import { nonExistingId, uniqueSuffix } from '../../src/utils/random';
import type { UserPayload } from '../../src/api';

/**
 * SR-API-005 - User account lifecycle: create, read, filter, update, upsert, uniqueness, validation, delete.
 * Requirement: SR-REQ-USR-01..05
 */
test.describe('SR-API-005 Users', () => {
  test(`SR-API-005 User account lifecycle with uniqueness, upsert and data validation ${TAG.SMOKE} ${TAG.REGRESSION}`, async ({
    api, tracker,
  }) => {
    const tag = uniqueSuffix();
    let user: UserPayload = new UserBuilder().withName(`Lifecycle ${tag}`).build();
    let userId = '';

    await test.step('1. Register a customer: 201 + created contract', async () => {
      const res = await api.users.create(user);
      verify(res).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS).matchesSchema(createdSchema).respondsWithinSla();
      userId = res.body._id;
      tracker.trackUserId(userId);
    });

    await test.step('2. GET by ID returns exactly what was sent, with a strict contract', async () => {
      const res = await api.users.getById(userId);
      verify(res).hasStatus(HTTP.OK).matchesSchema(userSchema).bodyMatches({ ...user, _id: userId });
    });

    await test.step('3. Filters: by email (exact), by partial name, and by role all find the user', async () => {
      const byEmail = await api.users.list({ email: user.email });
      verify(byEmail).hasStatus(HTTP.OK).matchesSchema(listSchema('usuarios', userSchema));
      expect(byEmail.body.quantidade).toBe(1);

      const byName = await api.users.list({ nome: tag });
      expect(byName.body.usuarios.map((u) => u._id)).toEqual([userId]);

      const byRole = await api.users.list({ nome: tag, administrador: 'false' });
      expect(byRole.body.quantidade).toBe(1);
      const wrongRole = await api.users.list({ nome: tag, administrador: 'true' });
      expect(wrongRole.body.quantidade).toBe(0);
    });

    await test.step('4. Duplicate email on create is rejected', async () => {
      verify(await api.users.create(new UserBuilder().withEmail(user.email).build()))
        .hasStatus(HTTP.BAD_REQUEST)
        .hasMessage(MSG.EMAIL_ALREADY_USED);
    });

    await test.step('5. Data-driven validation: every invalid payload returns 400 with a field error', async () => {
      for (const [name, overrides, field] of INVALID_USER_PAYLOADS) {
        const body = { ...new UserBuilder().build(), ...overrides };
        const res = await api.users.create(body);
        await test.step(`invalid: ${name}`, async () => {
          verify(res).hasStatus(HTTP.BAD_REQUEST).matchesSchema(validationErrorSchema).hasFieldError(field);
        });
        if (res.status === HTTP.CREATED) tracker.trackUserId(res.body._id);
      }
    });

    await test.step('6. Full update (PUT) of name, password and role is persisted', async () => {
      user = { ...user, nome: `Updated ${tag}`, password: 'Upd@ted-123', administrador: 'true' };
      verify(await api.users.update(userId, user)).hasStatus(HTTP.OK).hasMessage(MSG.PUT_SUCCESS);
      verify(await api.users.getById(userId)).bodyMatches({ ...user, _id: userId });
      verify(await api.auth.login(user.email, 'Upd@ted-123')).hasStatus(HTTP.OK);
    });

    await test.step('7. PUT that changes the email to another user\'s email is rejected', async () => {
      const other = new UserBuilder().build();
      const created = await api.users.create(other);
      tracker.trackUserId(created.body._id);
      verify(await api.users.update(userId, { ...user, email: other.email }))
        .hasStatus(HTTP.BAD_REQUEST)
        .hasMessage(MSG.EMAIL_ALREADY_USED);
    });

    await test.step('8. PUT to an unknown ID upserts: 201 with a NEW generated ID', async () => {
      const unknownId = nonExistingId();
      const res = await api.users.update(unknownId, new UserBuilder().build());
      verify(res).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS).matchesSchema(createdSchema);
      expect(res.body._id).not.toBe(unknownId);
      tracker.trackUserId(res.body._id);
    });

    await test.step('9. Delete the user: 200, then GET returns 400 "user not found"', async () => {
      verify(await api.users.remove(userId)).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_SUCCESS);
      verify(await api.users.getById(userId)).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.USER_NOT_FOUND);
      tracker.untrackUser(userId);
    });

    await test.step('10. Deleting again is safe: 200 "nothing deleted"', async () => {
      verify(await api.users.remove(userId)).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_NONE);
    });

    await test.step('11. Deleted credentials can no longer log in', async () => {
      verify(await api.auth.login(user.email, user.password)).hasStatus(HTTP.UNAUTHORIZED).hasMessage(MSG.LOGIN_FAIL);
    });

    await test.step('12. Malformed ID on GET is rejected by validation (400)', async () => {
      verify(await api.users.getById('short-id')).hasStatus(HTTP.BAD_REQUEST);
    });
  });
});
