import type { ServeRestApi } from '../api';
import { UserBuilder } from '../builders/UserBuilder';
import type { Session } from '../services/AccountService';

/**
 * Remembers everything a test creates and removes it afterwards, in dependency order:
 *   1) cancel open carts (restores stock, unblocks user/product deletion)
 *   2) delete products     3) delete users
 * Sessions are held by reference, so password changes made during a test are respected.
 * Cleanup never fails the test; leftovers are only logged.
 */
export class ResourceTracker {
  private readonly sessions = new Map<string, Session>();
  private readonly productIds = new Set<string>();
  private readonly extraUserIds = new Set<string>();

  trackSession(session: Session): void {
    this.sessions.set(session.id, session);
  }
  trackUserId(id: string): void {
    this.extraUserIds.add(id);
  }
  trackProduct(id: string): void {
    this.productIds.add(id);
  }
  untrackUser(id: string): void {
    this.sessions.delete(id);
    this.extraUserIds.delete(id);
  }
  untrackProduct(id: string): void {
    this.productIds.delete(id);
  }

  async cleanup(api: ServeRestApi): Promise<void> {
    const problems: string[] = [];

    // 1) Cancel carts with a fresh token (the stored one may be stale after a password change).
    for (const s of this.sessions.values()) {
      try {
        const login = await api.auth.login(s.user.email, s.user.password);
        if (login.status === 200) await api.carts.cancel(login.body.authorization);
      } catch (e) {
        problems.push(`cancel cart for ${s.user.email}: ${e}`);
      }
    }

    // 2) Delete products using a short-lived cleanup admin (test admins may already be gone).
    if (this.productIds.size) {
      const admin = new UserBuilder().asAdmin().withName('cleanup-bot').build();
      const created = await api.users.create(admin);
      const token = (await api.auth.login(admin.email, admin.password)).body.authorization;
      for (const id of this.productIds) {
        const res = await api.products.remove(id, token);
        if (res.status !== 200) problems.push(`product ${id}: ${res.status} ${JSON.stringify(res.body)}`);
      }
      await api.users.remove(created.body._id);
    }

    // 3) Delete users.
    for (const id of [...this.sessions.keys(), ...this.extraUserIds]) {
      const res = await api.users.remove(id);
      if (res.status !== 200) problems.push(`user ${id}: ${res.status} ${JSON.stringify(res.body)}`);
    }

    if (problems.length) console.warn(`[cleanup] leftovers:\n  ${problems.join('\n  ')}`);
  }
}
