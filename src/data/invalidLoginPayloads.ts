export interface InvalidLoginCase {
  name: string;
  body: Record<string, unknown>;
  expected: Record<string, string>;
}

export const invalidLoginPayloads = (email: string): InvalidLoginCase[] => [
  {
    name: 'missing email and password',
    body: {},
    expected: { email: 'email é obrigatório', password: 'password é obrigatório' },
  },
  {
    name: 'missing email',
    body: { password: 'Secret#2026' },
    expected: { email: 'email é obrigatório' },
  },
  {
    name: 'missing password',
    body: { email },
    expected: { password: 'password é obrigatório' },
  },
  {
    name: 'empty email and password',
    body: { email: '', password: '' },
    expected: { email: 'email não pode ficar em branco', password: 'password não pode ficar em branco' },
  },
  {
    name: 'malformed email',
    body: { email: 'abc', password: 'x' },
    expected: { email: 'email deve ser um email válido' },
  },
  {
    name: 'email is not a string',
    body: { email: 123, password: 'x' },
    expected: { email: 'email deve ser uma string' },
  },
  {
    name: 'unexpected extra field',
    body: { email, password: 'Secret#2026', x: 1 },
    expected: { x: 'x não é permitido' },
  },
];
