import { faker } from '@faker-js/faker';

/** Run-unique suffix so parallel runs and other people on the shared server never collide. */
export const uniqueSuffix = (): string => `${Date.now().toString(36)}${faker.string.alphanumeric(6)}`.toLowerCase();

export const uniqueEmail = (prefix = 'qa'): string => `${prefix}.${uniqueSuffix()}@sdet-test.com`;

/** A syntactically valid ServeRest ID (16 alphanumerics) that does not exist. */
export const nonExistingId = (): string => faker.string.alphanumeric(16);
