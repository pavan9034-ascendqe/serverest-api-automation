import { test as base, expect } from '@playwright/test';
import { ServeRestApi } from '../api';
import { ApiLogger } from '../core/ApiLogger';
import { AccountService, type Session } from '../services/AccountService';
import { CheckoutService } from '../services/CheckoutService';
import { InventoryService } from '../services/InventoryService';
import { ResourceTracker } from '../utils/ResourceTracker';

interface Fixtures {
  logger: ApiLogger;
  tracker: ResourceTracker;
  api: ServeRestApi;
  accounts: AccountService;
  inventory: InventoryService;
  checkout: CheckoutService;
  /** Fresh admin session (auto-cleaned). */
  admin: Session;
  /** Fresh customer session (auto-cleaned). */
  customer: Session;
}

/**
 * Dependency graph: logger + tracker -> api -> services -> sessions.
 * After each test: the API log is attached to the report, then everything created is cleaned up.
 */
export const test = base.extend<Fixtures>({
  logger: async ({}, use, testInfo) => {
    const logger = new ApiLogger();
    await use(logger);
    await testInfo.attach('api-log.json', { body: logger.toJSON(), contentType: 'application/json' });
  },

  api: async ({ request, logger }, use) => use(new ServeRestApi(request, logger)),

  tracker: async ({ request }, use) => {
    const tracker = new ResourceTracker();
    await use(tracker);
    // Cleanup uses a separate, silent logger so it doesn't clutter the test's API log.
    await tracker.cleanup(new ServeRestApi(request, new ApiLogger()));
  },

  accounts: async ({ api, tracker }, use) => use(new AccountService(api, tracker)),
  inventory: async ({ api, tracker }, use) => use(new InventoryService(api, tracker)),
  checkout: async ({ api }, use) => use(new CheckoutService(api)),

  admin: async ({ accounts }, use) => use(await accounts.createAdmin()),
  customer: async ({ accounts }, use) => use(await accounts.createCustomer()),
});

export { expect };
