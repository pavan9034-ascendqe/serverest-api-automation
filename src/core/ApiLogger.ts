export interface ApiLogEntry {
  timestamp: string;
  method: string;
  url: string;
  requestBody?: unknown;
  status: number;
  durationMs: number;
  responseBody: unknown;
}

/**
 * Collects every request/response made during one test.
 * The fixture attaches the log to the HTML report, so a failed test shows the full API conversation.
 */
export class ApiLogger {
  private readonly entries: ApiLogEntry[] = [];

  add(entry: ApiLogEntry): void {
    this.entries.push(entry);
    if (process.env.API_DEBUG === 'true') {
      console.log(`[api] ${entry.method} ${entry.url} -> ${entry.status} (${entry.durationMs} ms)`);
    }
  }

  all(): readonly ApiLogEntry[] {
    return this.entries;
  }

  /** Masks secrets so tokens/passwords never land in reports in clear text. */
  toJSON(): string {
    return JSON.stringify(this.entries, (key, value) => {
      if (key === 'authorization' && typeof value === 'string') return `${value.slice(0, 15)}***`;
      if (key === 'password' && typeof value === 'string') return '***';
      return value;
    }, 2);
  }
}
