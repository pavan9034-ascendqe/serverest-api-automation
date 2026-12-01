import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { ProductBuilder } from '../../src/builders/ProductBuilder';
import { UserBuilder } from '../../src/builders/UserBuilder';
import { HTTP } from '../../src/constants/httpStatus';
import { MSG } from '../../src/constants/messages';
import { TAG } from '../../src/constants/tags';
import type { ProductPayload } from '../../src/api';
import { createdSchema, listSchema, productSchema, validationErrorSchema } from '../../src/schemas';
import { uniqueSuffix } from '../../src/utils/random';

test.describe('SR-API-011 Product catalogue filters', () => {
  test(`SR-API-011 Product catalogue filters return exactly the matching products ${TAG.REGRESSION} ${TAG.NEGATIVE}`, async ({
    api, accounts, tracker,
  }) => {
    const tag = `TAG${uniqueSuffix()}`;
    const admin = await accounts.createSession(
      new UserBuilder().asAdmin().withEmail(`sr-api-011.${tag}@sdet-test.com`).build(),
    );
    const productPayloads: ProductPayload[] = [
      new ProductBuilder()
        .withName(`${tag} Alpha`)
        .withPrice(100)
        .withStock(5)
        .withDescription('kitchen gadget')
        .build(),
      new ProductBuilder()
        .withName(`${tag} Beta`)
        .withPrice(100)
        .withStock(0)
        .withDescription('garden tool')
        .build(),
      new ProductBuilder()
        .withName(`${tag} Gamma`)
        .withPrice(250)
        .withStock(5)
        .withDescription('kitchen knife')
        .build(),
    ];
    const productIds: string[] = [];

    await test.step('1. Create three uniquely tagged products as Admin', async () => {
      for (const product of productPayloads) {
        const res = await api.products.create(product, admin.token);
        if (res.status === HTTP.CREATED) tracker.trackProduct(res.body._id);
        verify(res).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS).matchesSchema(createdSchema);
        productIds.push(res.body._id);
      }
      expect(productIds).toHaveLength(3);
    });

    await test.step('2. Filter by the tag and validate the product-list schema', async () => {
      const res = await api.products.list({ nome: tag });
      verify(res).hasStatus(HTTP.OK).matchesSchema(listSchema('produtos', productSchema));
      expect(res.body.quantidade).toBe(3);
      expect(res.body.produtos.map((product) => product.nome).sort()).toEqual(
        [`${tag} Alpha`, `${tag} Beta`, `${tag} Gamma`].sort(),
      );
    });

    await test.step('3. Filter by a lowercase tag using case-insensitive name matching', async () => {
      const res = await api.products.list({ nome: tag.toLowerCase() });
      verify(res).hasStatus(HTTP.OK).matchesSchema(listSchema('produtos', productSchema));
      expect(res.body.quantidade).toBe(3);
      expect(res.body.produtos.map((product) => product.nome).sort()).toEqual(
        [`${tag} Alpha`, `${tag} Beta`, `${tag} Gamma`].sort(),
      );
    });

    await test.step('4. Filter by tagged name and price 100', async () => {
      const res = await api.products.list({ nome: tag, preco: 100 });
      verify(res).hasStatus(HTTP.OK).matchesSchema(listSchema('produtos', productSchema));
      expect(res.body.quantidade).toBe(2);
      expect(res.body.produtos.map((product) => product.nome).sort()).toEqual(
        [`${tag} Alpha`, `${tag} Beta`].sort(),
      );
    });

    await test.step('5. Filter by tagged name and zero stock', async () => {
      const res = await api.products.list({ nome: tag, quantidade: 0 });
      verify(res).hasStatus(HTTP.OK).matchesSchema(listSchema('produtos', productSchema));
      expect(res.body.quantidade).toBe(1);
      expect(res.body.produtos.map((product) => product.nome)).toEqual([`${tag} Beta`]);
    });

    await test.step('6. Filter by tagged name and partial description kitchen', async () => {
      const res = await api.products.list({ nome: tag, descricao: 'kitchen' });
      verify(res).hasStatus(HTTP.OK).matchesSchema(listSchema('produtos', productSchema));
      expect(res.body.quantidade).toBe(2);
      expect(res.body.produtos.map((product) => product.nome).sort()).toEqual(
        [`${tag} Alpha`, `${tag} Gamma`].sort(),
      );
    });

    await test.step('7. A no-match combination returns exactly an empty product list', async () => {
      const res = await api.products.list({ nome: tag, preco: 250, quantidade: 0 });
      verify(res).hasStatus(HTTP.OK).matchesSchema(listSchema('produtos', productSchema));
      expect(res.body).toEqual({ quantidade: 0, produtos: [] });
    });

    await test.step('8. Filter by Gamma product ID', async () => {
      const gammaId = productIds[2];
      const res = await api.products.list({ _id: gammaId });
      verify(res).hasStatus(HTTP.OK).matchesSchema(listSchema('produtos', productSchema));
      expect(res.body.quantidade).toBe(1);
      expect(res.body.produtos).toHaveLength(1);
      expect(res.body.produtos[0]).toMatchObject({ nome: `${tag} Gamma`, preco: 250, _id: gammaId });
    });

    await test.step('9. Invalid price and quantity filters return their exact validation errors', async () => {
      await test.step('9a. Non-numeric price is rejected', async () => {
        const res = await api.products.list({ preco: 'abc' });
        verify(res).hasStatus(HTTP.BAD_REQUEST).matchesSchema(validationErrorSchema);
        expect(res.body).toEqual({ preco: 'preco deve ser um número' });
      });
      await test.step('9b. Zero price is rejected', async () => {
        const res = await api.products.list({ preco: 0 });
        verify(res).hasStatus(HTTP.BAD_REQUEST).matchesSchema(validationErrorSchema);
        expect(res.body).toEqual({ preco: 'preco deve ser um número positivo' });
      });
      await test.step('9c. Negative quantity is rejected', async () => {
        const res = await api.products.list({ quantidade: -1 });
        verify(res).hasStatus(HTTP.BAD_REQUEST).matchesSchema(validationErrorSchema);
        expect(res.body).toEqual({ quantidade: 'quantidade deve ser maior ou igual a 0' });
      });
    });

    await test.step('10. Unknown filter parameter is rejected', async () => {
      const res = await api.products.list({ cor: 'red' });
      verify(res).hasStatus(HTTP.BAD_REQUEST).matchesSchema(validationErrorSchema);
      expect(res.body).toEqual({ cor: 'cor não é permitido' });
    });

    await test.step('11. Malformed product ID is rejected with the ID validation error', async () => {
      const res = await api.products.getById('abc');
      verify(res).hasStatus(HTTP.BAD_REQUEST);
      expect(res.body).toEqual({ id: 'id deve ter exatamente 16 caracteres alfanuméricos' });
    });

    await test.step('12. Delete all created products and confirm they and the tag filter are gone', async () => {
      for (const id of productIds) {
        verify(await api.products.remove(id, admin.token)).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_SUCCESS);
        tracker.untrackProduct(id);
        const deleted = await api.products.getById(id);
        verify(deleted).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.PRODUCT_NOT_FOUND);
      }
      const remaining = await api.products.list({ nome: tag });
      verify(remaining).hasStatus(HTTP.OK).matchesSchema(listSchema('produtos', productSchema));
      expect(remaining.body).toEqual({ quantidade: 0, produtos: [] });
    });
  });
});
