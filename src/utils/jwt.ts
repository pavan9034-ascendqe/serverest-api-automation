export interface ServeRestJwtPayload {
  email: string;
  password: string;
  iat: number;
  exp: number;
}

/** Decodes the payload of a "Bearer <jwt>" token (no signature check: tests only). */
export function decodeToken(bearer: string): ServeRestJwtPayload {
  const jwt = bearer.replace(/^Bearer\s+/, '');
  const [, payload] = jwt.split('.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

/** Returns the same token with its signature altered, for tamper tests. */
export function tamperSignature(bearer: string): string {
  const last = bearer.slice(-1);
  return bearer.slice(0, -1) + (last === 'A' ? 'B' : 'A');
}

/** Rebuilds the token with a forged payload but the original signature, for tamper tests. */
export function forgePayload(bearer: string, changes: Partial<ServeRestJwtPayload>): string {
  const [header, payload, signature] = bearer.replace(/^Bearer\s+/, '').split('.');
  const forged = { ...JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')), ...changes };
  return `Bearer ${header}.${Buffer.from(JSON.stringify(forged)).toString('base64url')}.${signature}`;
}
