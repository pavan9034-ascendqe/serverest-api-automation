import { expect } from '@playwright/test';
import { env } from '../../config/environments';
import type { ApiResponse } from '../core/ApiResponse';
import { validateSchema } from './schemaValidator';

/**
 * Fluent, reusable response assertions. Every failure message includes the
 * request and the response body, so a red test explains itself.
 *
 *   verify(res).hasStatus(201).hasMessage(MSG.POST_SUCCESS).matchesSchema(createdSchema).respondsWithinSla();
 */
export class ApiAssert<T> {
  constructor(private readonly res: ApiResponse<T>) {}

  private context(): string {
    return `${this.res.method} ${this.res.url} -> ${this.res.status}\nBody: ${JSON.stringify(this.res.body)}`;
  }

  hasStatus(expected: number): this {
    expect(this.res.status, `Unexpected status\n${this.context()}`).toBe(expected);
    return this;
  }

  hasMessage(expected: string): this {
    expect((this.res.body as { message?: string })?.message, `Unexpected message\n${this.context()}`).toBe(expected);
    return this;
  }

  messageContains(fragment: string): this {
    expect((this.res.body as { message?: string })?.message ?? '', this.context()).toContain(fragment);
    return this;
  }

  /** For validation errors: the body has an error entry for this field. */
  hasFieldError(field: string): this {
    expect(this.res.body as object, `Expected a validation error for "${field}"\n${this.context()}`).toHaveProperty(field);
    return this;
  }

  matchesSchema(schema: object): this {
    const { valid, errors } = validateSchema(this.res.body, schema);
    expect(valid, `Schema validation failed:\n${errors}\n${this.context()}`).toBe(true);
    return this;
  }

  bodyMatches(partial: Record<string, unknown>): this {
    expect(this.res.body as object, this.context()).toMatchObject(partial);
    return this;
  }

  respondsWithinSla(maxMs: number = env.responseTimeSlaMs): this {
    expect(this.res.durationMs, `Response took ${this.res.durationMs} ms (SLA ${maxMs} ms)\n${this.context()}`).toBeLessThanOrEqual(maxMs);
    return this;
  }

  hasHeader(name: string, pattern?: RegExp): this {
    const value = this.res.headers[name.toLowerCase()];
    expect(value, `Missing header "${name}"\n${this.context()}`).toBeDefined();
    if (pattern) expect(value).toMatch(pattern);
    return this;
  }
}

export const verify = <T>(res: ApiResponse<T>) => new ApiAssert(res);
