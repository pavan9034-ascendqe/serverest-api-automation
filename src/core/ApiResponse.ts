/** Typed, already-parsed HTTP response returned by every API client method. */
export interface ApiResponse<T = unknown> {
  status: number;
  body: T;
  headers: Record<string, string>;
  durationMs: number;
  url: string;
  method: string;
}
