import 'dotenv/config';

/**
 * Live ServeRest environment (https://serverest.dev).
 * BASE_URL can be overridden in .env, e.g. to point at a mirror of the live server.
 */
export const env = {
  name: 'live',
  baseURL: process.env.BASE_URL ?? 'https://serverest.dev',
  /** Max acceptable response time per request (ms). Generous because the live server is shared. */
  responseTimeSlaMs: Number(process.env.RESPONSE_TIME_SLA_MS ?? 5000),
  /** The live server blocks bursts that look like load testing, so tests run one at a time. */
  workers: Number(process.env.WORKERS ?? 1),
  /** How many times to retry a request that gets HTTP 429 (rate limited), honouring Retry-After. */
  maxRateLimitRetries: Number(process.env.MAX_RATE_LIMIT_RETRIES ?? 3),
} as const;
