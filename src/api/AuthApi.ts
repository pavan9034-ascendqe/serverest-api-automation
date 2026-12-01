import { BaseApiClient } from '../core/BaseApiClient';
import { ENDPOINTS } from '../constants/endpoints';
import type { LoginResponse } from './models';

export class AuthApi extends BaseApiClient {
  login(email: string, password: string, retryRateLimit = true) {
    return this.post<LoginResponse>(ENDPOINTS.LOGIN, { body: { email, password }, retryRateLimit });
  }

  /** Raw body variant for validation tests (missing/extra fields). */
  loginRaw(body: unknown) {
    return this.post<LoginResponse>(ENDPOINTS.LOGIN, { body });
  }
}
