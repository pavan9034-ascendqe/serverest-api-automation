import { expect } from '@playwright/test';
import type { ServeRestApi, UserPayload } from '../api';
import { verify } from '../assertions/ApiAssert';
import { UserBuilder } from '../builders/UserBuilder';
import { HTTP } from '../constants/httpStatus';
import { MSG } from '../constants/messages';
import type { ResourceTracker } from '../utils/ResourceTracker';

/** A registered, logged-in user. `user` always holds the current credentials. */
export interface Session {
  id: string;
  user: UserPayload;
  token: string;
}

/** Business workflows for accounts: register, log in, change role/password. */
export class AccountService {
  constructor(
    private readonly api: ServeRestApi,
    private readonly tracker: ResourceTracker,
  ) {}

  /** Registers a user (auto-cleaned) and returns its ID. */
  async register(user: UserPayload): Promise<string> {
    const res = await this.api.users.create(user);
    verify(res).hasStatus(HTTP.CREATED).hasMessage(MSG.POST_SUCCESS);
    this.tracker.trackUserId(res.body._id);
    return res.body._id;
  }

  async login(email: string, password: string): Promise<string> {
    const res = await this.api.auth.login(email, password);
    verify(res).hasStatus(HTTP.OK).hasMessage(MSG.LOGIN_SUCCESS);
    return res.body.authorization;
  }

  /** Registers + logs in. The session is tracked for cleanup. */
  async createSession(user: UserPayload = new UserBuilder().build()): Promise<Session> {
    const id = await this.register(user);
    const token = await this.login(user.email, user.password);
    const session: Session = { id, user: { ...user }, token };
    this.tracker.untrackUser(id);
    this.tracker.trackSession(session);
    return session;
  }

  createAdmin(): Promise<Session> {
    return this.createSession(new UserBuilder().asAdmin().build());
  }

  createCustomer(): Promise<Session> {
    return this.createSession(new UserBuilder().asCustomer().build());
  }

  /** Changes the role of an account via PUT /usuarios/{id}. Does not re-login. */
  async setRole(session: Session, admin: boolean): Promise<void> {
    const updated: UserPayload = { ...session.user, administrador: admin ? 'true' : 'false' };
    verify(await this.api.users.update(session.id, updated)).hasStatus(HTTP.OK).hasMessage(MSG.PUT_SUCCESS);
    session.user = updated;
  }

  /** Changes the password. Keeps the old token in the session so callers can prove it was revoked. */
  async changePassword(session: Session, newPassword: string): Promise<string> {
    const oldToken = session.token;
    const updated: UserPayload = { ...session.user, password: newPassword };
    verify(await this.api.users.update(session.id, updated)).hasStatus(HTTP.OK).hasMessage(MSG.PUT_SUCCESS);
    session.user = updated;
    return oldToken;
  }

  async relogin(session: Session): Promise<Session> {
    session.token = await this.login(session.user.email, session.user.password);
    return session;
  }

  /** Deletes the account and verifies it is gone. */
  async deleteAndVerify(session: Session): Promise<void> {
    verify(await this.api.users.remove(session.id)).hasStatus(HTTP.OK).hasMessage(MSG.DELETE_SUCCESS);
    verify(await this.api.users.getById(session.id)).hasStatus(HTTP.BAD_REQUEST).hasMessage(MSG.USER_NOT_FOUND);
    this.tracker.untrackUser(session.id);
  }

  async expectRole(session: Session, admin: boolean): Promise<void> {
    const res = await this.api.users.getById(session.id);
    verify(res).hasStatus(HTTP.OK);
    expect(res.body.administrador).toBe(admin ? 'true' : 'false');
  }
}
