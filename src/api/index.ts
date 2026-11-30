import type { APIRequestContext } from '@playwright/test';
import type { ApiLogger } from '../core/ApiLogger';
import { AuthApi } from './AuthApi';
import { CartsApi } from './CartsApi';
import { ProductsApi } from './ProductsApi';
import { UsersApi } from './UsersApi';

/** One object exposing every endpoint client, sharing the same request context and logger. */
export class ServeRestApi {
  readonly auth: AuthApi;
  readonly users: UsersApi;
  readonly products: ProductsApi;
  readonly carts: CartsApi;

  constructor(request: APIRequestContext, logger: ApiLogger) {
    this.auth = new AuthApi(request, logger);
    this.users = new UsersApi(request, logger);
    this.products = new ProductsApi(request, logger);
    this.carts = new CartsApi(request, logger);
  }
}

export * from './models';
