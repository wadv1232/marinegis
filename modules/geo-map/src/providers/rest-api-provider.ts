// =============================================================================
// @marinegis/geo-map - REST API Layer Provider
// =============================================================================
// Fetches map overlay items from a REST API backend using the native `fetch`
// API (zero external dependencies).
//
// Expected API contract:
//   GET  /baseUrl               → { items: T[], total: number }  (+ query params)
//   GET  /baseUrl/:id           → T
//   POST /baseUrl               → T
//   PUT  /baseUrl/:id           → T
//   DELETE /baseUrl/:id         → { success: boolean }
//
// Query parameters are automatically appended:
//   ?bounds=south,west,north,east
//   &search=...
//   &category=...
//   &page=...
//   &pageSize=...
// =============================================================================

import type { MapItem } from '../types';
import type {
  LayerProvider,
  LayerQuery,
  LayerQueryResult,
  RestApiProviderConfig,
} from './types';

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

/**
 * Layer provider that communicates with a REST API backend.
 *
 * Uses the browser's native `fetch` API — no external HTTP libraries required.
 * An optional `transformFn` can be provided to reshape API responses into
 * `MapItem` objects.
 *
 * @example
 * ```ts
 * const provider = new RestApiLayerProvider({
 *   id: 'notices',
 *   name: 'Maritime Notices',
 *   baseUrl: '/api/maritime/notices',
 *   category: 'notices',
 *   transformFn: (data) => ({
 *     id: data.uid as string,
 *     title: data.titleEn as string,
 *     latitude: data.lat as number,
 *     longitude: data.lng as number,
 *     category: data.noticeType as string,
 *   }),
 * });
 *
 * const result = await provider.query({
 *   bounds: { south: 30, west: 110, north: 45, east: 135 },
 *   page: 1,
 *   pageSize: 20,
 * });
 * ```
 */
export class RestApiLayerProvider implements LayerProvider<MapItem> {
  readonly id: string;
  readonly name: string;
  readonly category?: string;
  isActive: boolean;

  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;
  private readonly transformFn?: (data: Record<string, unknown>) => MapItem;

  constructor(config: RestApiProviderConfig) {
    this.id = config.id;
    this.name = config.name;
    this.category = config.category;
    this.isActive = true;
    this.baseUrl = config.baseUrl.replace(/\/+$/, ''); // strip trailing slash
    this.headers = { 'Content-Type': 'application/json', ...config.headers };
    this.transformFn = config.transformFn;
  }

  // -- Query ---------------------------------------------------------------

  /**
   * Query the REST API with optional spatial, text, and category filters.
   *
   * Builds query parameters from the filter and appends them to `baseUrl`.
   * Expects the server to return `{ items: T[], total: number }`.
   */
  async query(filter?: LayerQuery): Promise<LayerQueryResult<MapItem>> {
    const params = new URLSearchParams();

    if (filter?.bounds) {
      const { south, west, north, east } = filter.bounds;
      params.set('bounds', `${south},${west},${north},${east}`);
    }
    if (filter?.search) params.set('search', filter.search);
    if (filter?.category) params.set('category', filter.category);
    if (filter?.page) params.set('page', String(filter.page));
    if (filter?.pageSize) params.set('pageSize', String(filter.pageSize));

    const qs = params.toString();
    const url = `${this.baseUrl}${qs ? `?${qs}` : ''}`;

    const res = await this.fetchJson(url);

    // Support both { items, total } and bare array responses
    if (Array.isArray(res)) {
      const items = res.map((raw) => this.transform(raw));
      return { items, total: items.length, page: 1, pageSize: items.length };
    }

    const body = res as { items?: unknown[]; total?: number; page?: number; pageSize?: number };
    const rawItems = body.items ?? [];
    const items = rawItems.map((raw) => this.transform(raw as Record<string, unknown>));

    return {
      items,
      total: body.total ?? items.length,
      page: body.page ?? filter?.page ?? 1,
      pageSize: body.pageSize ?? filter?.pageSize ?? 50,
    };
  }

  // -- Read ----------------------------------------------------------------

  /** Fetch a single item by ID via `GET /baseUrl/:id`. */
  async getById(id: string): Promise<MapItem | null> {
    try {
      const res = await this.fetchJson(`${this.baseUrl}/${encodeURIComponent(id)}`);
      if (!res || (typeof res === 'object' && 'success' in res && !(res as { success: boolean }).success)) {
        return null;
      }
      return this.transform(res as Record<string, unknown>);
    } catch {
      return null;
    }
  }

  // -- Create --------------------------------------------------------------

  /** Create a new item via `POST /baseUrl` with the item data as JSON body. */
  async create(item: Omit<MapItem, 'id'>): Promise<MapItem> {
    const res = await this.fetchJson(this.baseUrl, {
      method: 'POST',
      body: JSON.stringify(item),
    });
    return this.transform(res as Record<string, unknown>);
  }

  // -- Update --------------------------------------------------------------

  /** Update an item via `PUT /baseUrl/:id` with partial data as JSON body. */
  async update(id: string, data: Partial<MapItem>): Promise<MapItem | null> {
    try {
      const res = await this.fetchJson(`${this.baseUrl}/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      if (!res || (typeof res === 'object' && 'success' in res && !(res as { success: boolean }).success)) {
        return null;
      }
      return this.transform(res as Record<string, unknown>);
    } catch {
      return null;
    }
  }

  // -- Delete --------------------------------------------------------------

  /** Delete an item via `DELETE /baseUrl/:id`. Returns `true` on success. */
  async delete(id: string): Promise<boolean> {
    try {
      const res = await this.fetchJson(`${this.baseUrl}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      // Support both { success: true } and bare 200 OK (null body)
      if (res === null || res === undefined) return true;
      if (typeof res === 'object' && 'success' in (res as Record<string, unknown>)) {
        return !!(res as { success: boolean }).success;
      }
      return true;
    } catch {
      return false;
    }
  }

  // -- Internal ------------------------------------------------------------

  /**
   * Low-level fetch helper with error handling.
   *
   * Sends configured headers and returns the parsed JSON body.
   * Throws on non-2xx responses.
   */
  private async fetchJson(
    url: string,
    init?: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> },
  ): Promise<unknown> {
    const res = await fetch(url, {
      ...init,
      headers: { ...this.headers, ...init?.headers },
    });

    if (!res.ok) {
      throw new Error(
        `RestApiLayerProvider [${this.id}]: ${res.status} ${res.statusText} — ${url}`,
      );
    }

    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as unknown;
  }

  /**
   * Transform a raw API response object into a `MapItem`.
   *
   * If a `transformFn` was provided in the constructor it is used;
   * otherwise the raw object is cast to `MapItem`.
   */
  private transform(raw: Record<string, unknown>): MapItem {
    if (this.transformFn) {
      return this.transformFn(raw);
    }
    return raw as unknown as MapItem;
  }
}
