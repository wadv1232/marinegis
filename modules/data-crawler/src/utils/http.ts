// ============================================
// @marinegis/data-crawler - HTTP Utilities
// ============================================
// Generic HTTP fetch helpers with timeout, error handling,
// and convenience methods for common content types.
// Works in both Node.js 18+ and browser environments.

// ─── Fetch with Timeout ──────────────────────────────────────────

/**
 * Fetch a URL with automatic timeout and error handling.
 *
 * Wraps the native `fetch` API with:
 * - Configurable timeout via `AbortSignal.timeout()`
 * - Throws descriptive errors on non-OK HTTP responses
 *
 * @param url - The URL to fetch
 * @param options - Standard fetch RequestInit options (signal will be overridden)
 * @param timeoutMs - Timeout in milliseconds (default: 30000)
 * @returns Response object if the request succeeds
 * @throws Error if the HTTP response is not OK or the request times out
 *
 * @example
 * ```ts
 * const response = await fetchWithTimeout('https://example.com/data', {}, 5000);
 * const body = await response.text();
 * ```
 */
export async function fetchWithTimeout(
  url: string,
  options?: RequestInit,
  timeoutMs: number = 30000,
): Promise<Response> {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText} for ${url}`);
  }
  return response;
}

// ─── Fetch Text ──────────────────────────────────────────────────

/**
 * Fetch a URL and return the response body as a UTF-8 text string.
 *
 * @param url - The URL to fetch
 * @param options - Standard fetch RequestInit options
 * @param timeoutMs - Timeout in milliseconds (default: 30000)
 * @returns The response body as a text string
 *
 * @example
 * ```ts
 * const html = await fetchText('https://example.com/page');
 * ```
 */
export async function fetchText(
  url: string,
  options?: RequestInit,
  timeoutMs?: number,
): Promise<string> {
  const response = await fetchWithTimeout(url, options, timeoutMs);
  return response.text();
}

// ─── Fetch JSON ──────────────────────────────────────────────────

/**
 * Fetch a URL and parse the response body as JSON.
 *
 * @typeParam T - The expected JSON response type
 * @param url - The URL to fetch
 * @param options - Standard fetch RequestInit options
 * @param timeoutMs - Timeout in milliseconds (default: 30000)
 * @returns The parsed JSON response
 *
 * @example
 * ```ts
 * const data = await fetchJson<{ results: string[] }>('https://api.example.com/search');
 * ```
 */
export async function fetchJson<T = unknown>(
  url: string,
  options?: RequestInit,
  timeoutMs?: number,
): Promise<T> {
  const response = await fetchWithTimeout(url, options, timeoutMs);
  return response.json() as Promise<T>;
}

// ─── URL Reachability ────────────────────────────────────────────

/**
 * Check if a URL is reachable by issuing a HEAD request.
 *
 * Falls back to a GET request if HEAD is not supported,
 * and returns false if any error occurs (timeout, DNS failure, etc.).
 *
 * @param url - The URL to check
 * @param timeoutMs - Timeout in milliseconds (default: 10000)
 * @returns true if the URL responds with a 2xx or 3xx status, false otherwise
 *
 * @example
 * ```ts
 * const reachable = await isUrlReachable('https://example.com', 5000);
 * if (!reachable) {
 *   console.warn('Source is offline');
 * }
 * ```
 */
export async function isUrlReachable(
  url: string,
  timeoutMs: number = 10000,
): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'follow',
    });
    return response.ok || (response.status >= 300 && response.status < 400);
  } catch {
    // If HEAD fails, try GET as some servers don't support HEAD
    try {
      const response = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}
