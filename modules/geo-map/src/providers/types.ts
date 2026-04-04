// =============================================================================
// @marinegis/geo-map - LayerProvider Types
// =============================================================================
// Generic abstraction for overlay data sources on a map.
// Implement this interface to connect the map to any backend:
// - StaticLayerProvider: in-memory / static data
// - RestApiLayerProvider: REST API endpoints
// - (future) WebSocketLayerProvider: real-time data via WebSocket
// - (future) LocalStorageLayerProvider: browser-persisted data
// =============================================================================

import type { MapItem } from '../types';

// ---------------------------------------------------------------------------
// Query Types
// ---------------------------------------------------------------------------

/**
 * Query filter for spatial / text queries on a layer.
 *
 * All fields are optional. When no filters are provided the provider
 * returns its default result set (respecting internal pagination).
 *
 * @example
 * ```ts
 * // Spatial query — only items inside a bounding box
 * const filter: LayerQuery = {
 *   bounds: { south: 30, west: 110, north: 45, east: 135 },
 * };
 *
 * // Text search with pagination
 * const filter: LayerQuery = {
 *   search: 'piracy',
 *   page: 1,
 *   pageSize: 20,
 * };
 *
 * // Combined spatial + category filter
 * const filter: LayerQuery = {
 *   bounds: { south: -10, west: 40, north: 10, east: 60 },
 *   category: 'navigational_warning',
 * };
 * ```
 */
export interface LayerQuery {
  /** Bounding box filter. Only items whose coordinates fall inside this box are returned. */
  bounds?: { south: number; west: number; north: number; east: number };
  /** Full-text search across title and other string fields */
  search?: string;
  /** Category filter — only items matching this category key are returned */
  category?: string;
  /** 1-based page index for paginated results (default: 1) */
  page?: number;
  /** Number of items per page (default: 50) */
  pageSize?: number;
}

// ---------------------------------------------------------------------------
// Result Types
// ---------------------------------------------------------------------------

/**
 * Paginated result returned by `LayerProvider.query()`.
 *
 * @typeParam T - The concrete `MapItem` subtype managed by the provider.
 *
 * @example
 * ```ts
 * const result: LayerQueryResult<MapItem> = {
 *   items: [...],
 *   total: 142,
 *   page: 1,
 *   pageSize: 50,
 * };
 * ```
 */
export interface LayerQueryResult<T extends MapItem = MapItem> {
  /** Items returned for the current page */
  items: T[];
  /** Total number of items matching the query (across all pages) */
  total: number;
  /** Current page index (1-based) */
  page: number;
  /** Number of items per page */
  pageSize: number;
}

// ---------------------------------------------------------------------------
// REST API Configuration
// ---------------------------------------------------------------------------

/**
 * Configuration object for constructing a {@link RestApiLayerProvider}.
 *
 * @example
 * ```ts
 * const provider = new RestApiLayerProvider({
 *   id: 'notices',
 *   name: 'Maritime Notices',
 *   baseUrl: '/api/maritime/notices',
 *   category: 'notices',
 *   headers: { 'X-API-Key': 'secret' },
 *   transformFn: (data) => ({
 *     id: data.uid,
 *     title: data.titleEn,
 *     latitude: data.lat,
 *     longitude: data.lng,
 *   }),
 * });
 * ```
 */
export interface RestApiProviderConfig {
  /** Unique provider identifier (must be unique within a registry) */
  id: string;
  /** Human-readable display name */
  name: string;
  /** Base URL for the REST API endpoint, e.g. `/api/overlay/points` */
  baseUrl: string;
  /** Layer category for legend grouping */
  category?: string;
  /** Additional HTTP headers sent with every request */
  headers?: Record<string, string>;
  /**
   * Optional transformation function applied to each item returned by the API.
   * Use this when the backend data shape differs from `MapItem`.
   * If omitted the raw JSON object is cast to `MapItem`.
   */
  transformFn?: (data: Record<string, unknown>) => MapItem;
}

// ---------------------------------------------------------------------------
// Core Interface
// ---------------------------------------------------------------------------

/**
 * Abstract `LayerProvider` — the core interface for overlay data sources.
 *
 * Implement this interface to connect the map to any data backend:
 *
 * | Implementation | Backend |
 * |---|---|
 * | `StaticLayerProvider` | In-memory / static arrays |
 * | `RestApiLayerProvider` | REST API endpoints |
 * | *WebSocketLayerProvider* | Real-time via WebSocket (consumer-implemented) |
 * | *LocalStorageLayerProvider* | Browser-persisted data (consumer-implemented) |
 *
 * @typeParam T - The concrete `MapItem` subtype managed by this provider.
 *
 * @example
 * ```ts
 * class CustomProvider implements LayerProvider<MapItem> {
 *   readonly id = 'custom';
 *   readonly name = 'Custom Provider';
 *   isActive = true;
 *
 *   async query(filter?: LayerQuery): Promise<LayerQueryResult<MapItem>> {
 *     // fetch from custom backend
 *   }
 *   async getById(id: string): Promise<MapItem | null> { ... }
 *   async create(item: Omit<MapItem, 'id'>): Promise<MapItem> { ... }
 *   async update(id: string, data: Partial<MapItem>): Promise<MapItem | null> { ... }
 *   async delete(id: string): Promise<boolean> { ... }
 * }
 * ```
 */
export interface LayerProvider<T extends MapItem = MapItem> {
  /** Unique provider identifier (must be unique within a registry) */
  readonly id: string;
  /** Human-readable display name */
  readonly name: string;
  /** Layer category for legend grouping */
  readonly category?: string;
  /** Whether this provider is currently active. Toggling this filters it from query results. */
  isActive: boolean;

  /**
   * Query items with optional spatial, text, and category filters.
   *
   * @param filter - Optional query filters (bounds, search, category, pagination)
   * @returns A paginated result containing matching items and the total count
   */
  query(filter?: LayerQuery): Promise<LayerQueryResult<T>>;

  /**
   * Get a single item by its unique identifier.
   *
   * @param id - The item's `id` field
   * @returns The matching item, or `null` if not found
   */
  getById(id: string): Promise<T | null>;

  /**
   * Create a new item in the data source.
   *
   * @param item - The item data without an `id` (the backend will assign one)
   * @returns The created item (including its assigned `id`)
   */
  create(item: Omit<T, 'id'>): Promise<T>;

  /**
   * Update an existing item by merging partial data.
   *
   * @param id - The item's `id` field
   * @param data - A partial object with fields to update
   * @returns The updated item, or `null` if the item was not found
   */
  update(id: string, data: Partial<T>): Promise<T | null>;

  /**
   * Delete an item from the data source.
   *
   * @param id - The item's `id` field
   * @returns `true` if the item was deleted, `false` if it was not found
   */
  delete(id: string): Promise<boolean>;

  /**
   * Subscribe to real-time updates from this provider.
   *
   * Providers that support push-based updates (e.g., WebSocket) should
   * implement this method. The callback is invoked with the full list of
   * current items whenever the data changes.
   *
   * @param callback - Function invoked with the updated items array
   * @returns An unsubscribe function that cleans up the subscription
   */
  subscribe?(callback: (items: T[]) => void): () => void;
}
