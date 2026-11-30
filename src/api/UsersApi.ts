import { BaseApiClient } from '../core/BaseApiClient';
import { ENDPOINTS } from '../constants/endpoints';
import type { CreatedResponse, MessageResponse, User, UserList, UserPayload } from './models';

export class UsersApi extends BaseApiClient {
  list(query?: Partial<Record<keyof User, string>>) {
    return this.get<UserList>(ENDPOINTS.USERS, { query });
  }
  getById(id: string) {
    return this.get<User & MessageResponse>(ENDPOINTS.USER_BY_ID(id));
  }
  create(user: Partial<UserPayload> | Record<string, unknown> | string, headers?: Record<string, string>) {
    return this.post<CreatedResponse>(ENDPOINTS.USERS, { body: user, headers });
  }
  update(id: string, user: Partial<UserPayload>) {
    return this.put<CreatedResponse>(ENDPOINTS.USER_BY_ID(id), { body: user });
  }
  remove(id: string) {
    return this.delete<MessageResponse & { idCarrinho?: string }>(ENDPOINTS.USER_BY_ID(id));
  }
}
