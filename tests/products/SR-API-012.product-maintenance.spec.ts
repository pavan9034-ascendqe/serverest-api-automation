import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { UserBuilder } from '../../src/builders/UserBuilder';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG as TEST_TAG } from '../../src/constants/tags';
import { createdSchema, productSchema, validationErrorSchema } from '../../src/schemas';
import { nonExistingId, uniqueSuffix } from '../../src/utils/random';
import type { Product, ProductPayload } from '../../src/api';

test.describe('SR-API-012 Product maintenance', () => {
  test(`SR-API-012 Product field limits, trimming, upsert and access control ${TEST_TAG.REGRESSION} ${TEST_TAG.NEGATIVE} @automatable @boundary @data-driven`, async ({
    api, tracker,
  }) => {
    const tag = `TAG${uniqueSuffix()}`;
    const noRetry = false;
    let adminToken = '';
    let customerToken = '';
    let adminId = '';
    let customerId = '';
    const createdIds: string[] = [];
    let baseProduct!: Product;
    let upsertedProduct!: Product;

    const createTracked = async (payload: ProductPayload): Promise<Product> => {
      const response = await api.products.create(payload, adminToken, noRetry);
      if (response.status === HTTP.CREATED) {
        tracker.trackProduct(response.body._id);
        createdIds.push(response.body._id);
      }
      verify(response).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS).matchesSchema(createdSchema);
      return { ...payload, _id: response.body._id };
    };

    await test.step('0. Create and log in unique admin and customer accounts', async () => {
      const adminUser = new UserBuilder()
        .asAdmin()
        .withName(`${tag} Admin`)
        .withEmail(`${tag}.admin.${uniqueSuffix()}@sdet-test.com`)
        .build();
      const adminResponse = await api.users.create(adminUser, noRetry);
      verify(adminResponse).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS);
      adminId = adminResponse.body._id;
      tracker.trackUserId(adminId);
      const adminLogin = await api.auth.login(adminUser.email, adminUser.password, noRetry);
      verify(adminLogin).hasStatus(HTTP.OK).hasMessage(MSG.LOGIN_SUCCESS);
      adminToken = adminLogin.body.authorization;

      const customerUser = new UserBuilder()
        .asCustomer()
        .withName(`${tag} Customer`)
        .withEmail(`${tag}.customer.${uniqueSuffix()}@sdet-test.com`)
        .build();
      const customerResponse = await api.users.create(customerUser, noRetry);
      verify(customerResponse).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS);
      customerId = customerResponse.body._id;
      tracker.trackUserId(customerId);
      const customerLogin = await api.auth.login(customerUser.email, customerUser.password, noRetry);
      verify(customerLogin).hasStatus(HTTP.OK).hasMessage(MSG.LOGIN_SUCCESS);
      customerToken = customerLogin.body.authorization;
    });

    await test.step('1. Admin creates the tagged base product', async () => {
      baseProduct = await createTracked(new ProductBuilder()
        .withName(`${tag} Base`)
        .withPrice(500)
        .withDescription('base product')
        .withStock(10)
        .build());
    });

    await test.step('2. Lowest valid values are accepted and returned by GET', async () => {
      const edge = await createTracked(new ProductBuilder()
        .withName(`${tag} Edge`)
        .withPrice(1)
        .withDescription('edge')
        .withStock(0)
        .build());
      const response = await api.products.getById(edge._id, noRetry);
      verify(response).hasStatus(HTTP.OK).matchesSchema(productSchema);
      expect(response.body).toMatchObject({ nome: `${tag} Edge`, preco: 1, descricao: 'edge', quantidade: 0 });
    });

    await test.step('3. Data-driven product field boundaries return exact validation errors', async () => {
      const invalidCases: Array<{
        name: string;
        invalidField: string;
        invalidValue: unknown;
        expectedError: string;
        blankName?: boolean;
      }> = [
        { name: 'price zero', invalidField: 'preco', invalidValue: 0, expectedError: 'preco deve ser um número positivo' },
        { name: 'negative price', invalidField: 'preco', invalidValue: -5, expectedError: 'preco deve ser um número positivo' },
        { name: 'fractional price', invalidField: 'preco', invalidValue: 10.5, expectedError: 'preco deve ser um inteiro' },
        { name: 'negative quantity', invalidField: 'quantidade', invalidValue: -1, expectedError: 'quantidade deve ser maior ou igual a 0' },
        { name: 'quantity above safe integer', invalidField: 'quantidade', invalidValue: 9007199254740992, expectedError: 'quantidade não pode ser maior que 9007199254740991' },
        { name: 'blank description', invalidField: 'descricao', invalidValue: '', expectedError: 'descricao não pode ficar em branco' },
        { name: 'whitespace-only name', invalidField: 'nome', invalidValue: '   ', expectedError: 'nome não pode ficar em branco', blankName: true },
      ];

      for (const invalidCase of invalidCases) {
        await test.step(`Invalid product: ${invalidCase.name}`, async () => {
          const validPayload = new ProductBuilder()
            .withName(invalidCase.blankName ? '   ' : `${tag} Invalid ${invalidCase.name} ${uniqueSuffix()}`)
            .withPrice(50)
            .withDescription('valid description')
            .withStock(5)
            .build();
          const payload = { ...validPayload, [invalidCase.invalidField]: invalidCase.invalidValue };
          const response = await api.products.create(payload, adminToken, noRetry);
          if (response.status === HTTP.CREATED) {
            tracker.trackProduct(response.body._id);
            createdIds.push(response.body._id);
          }
          verify(response).hasStatus(HTTP.BAD_REQUEST).matchesSchema(validationErrorSchema);
          expect(response.body).toEqual({ [invalidCase.invalidField]: invalidCase.expectedError });
        });
      }
    });

    await test.step('4. Product creation trims leading and trailing name spaces', async () => {
      const spacedPayload: ProductPayload = {
        nome: `  ${tag} Spaced  `,
        preco: 20,
        descricao: 'spaced',
        quantidade: 3,
      };
      const response = await api.products.create(spacedPayload, adminToken, noRetry);
      if (response.status === HTTP.CREATED) {
        tracker.trackProduct(response.body._id);
        createdIds.push(response.body._id);
      }
      verify(response).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS).matchesSchema(createdSchema);
      const getResponse = await api.products.getById(response.body._id, noRetry);
      verify(getResponse).hasStatus(HTTP.OK).matchesSchema(productSchema);
      expect(getResponse.body.nome).toBe(`${tag} Spaced`);
    });

    await test.step('5. Whitespace-surrounded duplicate base name is rejected after trimming', async () => {
      const response = await api.products.create({
        nome: `  ${tag} Base  `,
        preco: 20,
        descricao: 'duplicate base product',
        quantidade: 3,
      }, adminToken, noRetry);
      verify(response).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.NAME_ALREADY_USED);
    });

    await test.step('6. Optional image URL is accepted and returned by GET', async () => {
      const imageUrl = 'https://example.com/pen.png';
      const imageProduct = await createTracked({
        nome: `${tag} Img`,
        preco: 30,
        descricao: 'with image',
        quantidade: 2,
        imagem: imageUrl,
      });
      const response = await api.products.getById(imageProduct._id, noRetry);
      verify(response).hasStatus(HTTP.OK).matchesSchema(productSchema);
      expect(response.body.imagem).toBe(imageUrl);
    });

    await test.step('7. Full replacement PUT updates price and preserves other submitted fields', async () => {
      const response = await api.products.update(baseProduct._id, {
        nome: `${tag} Base`,
        preco: 650,
        descricao: 'base product',
        quantidade: 10,
      }, adminToken, noRetry);
      verify(response).hasStatus(HTTP.OK).hasMessage(MSG.PUT_SUCCESS);
      const getResponse = await api.products.getById(baseProduct._id, noRetry);
      verify(getResponse).hasStatus(HTTP.OK).matchesSchema(productSchema);
      expect(getResponse.body).toMatchObject({
        _id: baseProduct._id,
        nome: `${tag} Base`,
        preco: 650,
        descricao: 'base product',
        quantidade: 10,
      });
      baseProduct = getResponse.body;
    });

    await test.step('8. Partial PUT rejects missing required fields and leaves base product unchanged', async () => {
      const response = await api.products.update(baseProduct._id, {
        nome: `${tag} Base`,
        preco: 700,
      }, adminToken, noRetry);
      verify(response).hasStatus(HTTP.BAD_REQUEST).matchesSchema(validationErrorSchema);
      expect(response.body).toEqual({
        descricao: 'descricao é obrigatório',
        quantidade: 'quantidade é obrigatório',
      });
      const getResponse = await api.products.getById(baseProduct._id, noRetry);
      verify(getResponse).hasStatus(HTTP.OK).matchesSchema(productSchema);
      expect(getResponse.body).toMatchObject({ preco: 650, descricao: 'base product', quantidade: 10 });
    });

    await test.step('9. PUT to an unknown valid ID upserts a product under a different ID', async () => {
      const unknownId = nonExistingId();
      const response = await api.products.update(unknownId, {
        nome: `${tag} Upserted`,
        preco: 40,
        descricao: 'upsert',
        quantidade: 4,
      }, adminToken, noRetry);
      verify(response).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS).matchesSchema(createdSchema);
      expect(response.body._id).not.toBe(unknownId);
      tracker.trackProduct(response.body._id);
      createdIds.push(response.body._id);
      const getResponse = await api.products.getById(response.body._id, noRetry);
      verify(getResponse).hasStatus(HTTP.OK).matchesSchema(productSchema);
      expect(getResponse.body).toMatchObject({
        _id: response.body._id,
        nome: `${tag} Upserted`,
        preco: 40,
        descricao: 'upsert',
        quantidade: 4,
      });
      upsertedProduct = getResponse.body;
    });

    await test.step('10. Renaming the upserted product to the base name is rejected', async () => {
      const response = await api.products.update(upsertedProduct._id, {
        nome: `${tag} Base`,
        preco: upsertedProduct.preco,
        descricao: upsertedProduct.descricao,
        quantidade: upsertedProduct.quantidade,
      }, adminToken, noRetry);
      verify(response).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.NAME_ALREADY_USED);
    });

    await test.step('11. Customer and anonymous updates are denied with exact authorization errors', async () => {
      const replacement: ProductPayload = {
        nome: `${tag} Base`,
        preco: 650,
        descricao: 'base product',
        quantidade: 10,
      };
      verify(await api.products.update(baseProduct._id, replacement, customerToken, noRetry))
        .hasStatus(HTTP.FORBIDDEN)
        .hasMessage(MSG.REQUIRED_ADMIN);
      verify(await api.products.update(baseProduct._id, replacement, undefined, noRetry))
        .hasStatus(HTTP.UNAUTHORIZED)
        .hasMessage(MSG.INVALID_TOKEN);
      const getResponse = await api.products.getById(baseProduct._id, noRetry);
      verify(getResponse).hasStatus(HTTP.OK);
      expect(getResponse.body).toMatchObject({ preco: 650, descricao: 'base product', quantidade: 10 });
    });

    await test.step('12. Delete every test-created product and verify each is gone', async () => {
      for (const id of createdIds) {
        verify(await api.products.remove(id, adminToken, noRetry))
          .hasStatus(HTTP.OK)
          .hasMessage(MSG.DELETE_SUCCESS);
        verify(await api.products.getById(id, noRetry))
          .hasStatus(HTTP.BAD_REQUEST)
          .hasMessage(MSG.PRODUCT_NOT_FOUND);
        tracker.untrackProduct(id);
      }
      for (const id of [adminId, customerId]) {
        verify(await api.users.remove(id, noRetry)).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_SUCCESS);
        verify(await api.users.getById(id, noRetry)).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.USER_NOT_FOUND);
        tracker.untrackUser(id);
      }
    });
  });
});
