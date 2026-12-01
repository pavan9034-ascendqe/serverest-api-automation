import { BaseApiClient } from '../core/BaseApiClient';
import { ENDPOINTS } from '../constants/endpoints';
import type { CreatedResponse, MessageResponse, User, UserList, UserPayload } from './models';

export class UsersApi extends BaseApiClient {
  list(query?: Partial<Record<keyof User, string>>) {
    return this.get<UserList>(ENDPOINTS.USERS, { query });
  }
  getById(id: string, retryRateLimit = true) {
    return this.get<User & MessageResponse>(ENDPOINTS.USER_BY_ID(id), { retryRateLimit });
  }
  create(user: Partial<UserPayload> | Record<string, unknown>, retryRateLimit = true) {
    return this.post<CreatedResponse>(ENDPOINTS.USERS, { body: user, retryRateLimit });
  }
  update(id: string, user: Partial<UserPayload>) {
    return this.put<CreatedResponse>(ENDPOINTS.USER_BY_ID(id), { body: user });
  }
  remove(id: string, retryRateLimit = true) {
    return this.delete<MessageResponse & { idCarrinho?: string }>(ENDPOINTS.USER_BY_ID(id), { retryRateLimit });
  }
}
