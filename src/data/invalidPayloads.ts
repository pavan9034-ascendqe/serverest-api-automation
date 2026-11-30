/**
 * Data-driven negative inputs. Each row: [case name, field overrides, field expected to fail].
 * Add a row here to add a test; no test code changes needed.
 */
export type InvalidCase = readonly [name: string, overrides: Record<string, unknown>, field: string];

export const INVALID_USER_PAYLOADS: InvalidCase[] = [
  ['missing nome', { nome: undefined }, 'nome'],
  ['empty nome', { nome: '' }, 'nome'],
  ['email without domain', { email: 'qa.user@' }, 'email'],
  ['email as number', { email: 12345 }, 'email'],
  ['empty password', { password: '' }, 'password'],
  ['administrador as boolean', { administrador: true }, 'administrador'],
  ['administrador outside enum', { administrador: 'yes' }, 'administrador'],
  ['unexpected extra field', { role: 'superuser' }, 'role'],
];
