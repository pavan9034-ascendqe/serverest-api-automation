import { BaseApiClient } from '../core/BaseApiClient';
import { ENDPOINTS } from '../constants/endpoints';
import type { LoginResponse } from './models';

export class AuthApi extends BaseApiClient {
  login(email: string, password: string) {
    return this.post<LoginResponse>(ENDPOINTS.LOGIN, { body: { email, password } });
  }

  /** Raw body variant for validation tests (missing/extra fields). */
  loginRaw(body: unknown) {
    return this.post<LoginResponse>(ENDPOINTS.LOGIN, { body });
  }

  getLogin() {
    return this.get(ENDPOINTS.LOGIN);
  }
}
