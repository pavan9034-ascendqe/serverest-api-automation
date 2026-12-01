import type { APIRequestContext } from '@playwright/test';
import type { ApiResponse } from './ApiResponse';
import type { ApiLogger } from './ApiLogger';
import { env } from '../../config/environments';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
type Query = Record<string, string | number | boolean>;

export interface RequestOptions {
  token?: string;
  query?: Query;
  body?: unknown;
  headers?: Record<string, string>;
  retryRateLimit?: boolean;
}

/**
 * Single place where HTTP happens. Every endpoint client extends this, so
 * auth headers, timing, JSON parsing and logging are written once.
 */
export abstract class BaseApiClient {
  constructor(
    protected readonly request: APIRequestContext,
    protected readonly logger: ApiLogger,
  ) {}

  protected get<T>(path: string, opts: RequestOptions = {}) {
    return this.send<T>('GET', path, opts);
  }
  protected post<T>(path: string, opts: RequestOptions = {}) {
    return this.send<T>('POST', path, opts);
  }
  protected put<T>(path: string, opts: RequestOptions = {}) {
    return this.send<T>('PUT', path, opts);
  }
  protected delete<T>(path: string, opts: RequestOptions = {}) {
    return this.send<T>('DELETE', path, opts);
  }

  private async send<T>(method: Method, path: string, opts: RequestOptions): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = { ...opts.headers };
    if (opts.token !== undefined) headers.Authorization = opts.token;

    // The live server answers 429 + Retry-After when it is busy: wait and retry instead of failing.
    let attempt = 0;
    let started = Date.now();
    let res = await this.request.fetch(path, { method, headers, params: opts.query, data: opts.body });
    while (opts.retryRateLimit !== false && res.status() === 429 && attempt < env.maxRateLimitRetries) {
      attempt++;
      const waitSec = Math.min(Number(res.headers()['retry-after']) || 5, 60);
      console.warn(`[api] 429 on ${method} ${path}: retry ${attempt}/${env.maxRateLimitRetries} in ${waitSec}s`);
      await new Promise((r) => setTimeout(r, waitSec * 1000));
      started = Date.now();
      res = await this.request.fetch(path, { method, headers, params: opts.query, data: opts.body });
    }
    const durationMs = Date.now() - started;

    const text = await res.text();
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      /* non-JSON body: keep raw text */
    }

    this.logger.add({
      timestamp: new Date(started).toISOString(),
      method,
      url: res.url(),
      requestBody: opts.body,
      status: res.status(),
      durationMs,
      responseBody: body,
    });

    return { status: res.status(), body: body as T, headers: res.headers(), durationMs, url: res.url(), method };
  }
}
