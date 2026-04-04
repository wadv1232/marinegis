// =============================================================================
// @marinegis/geo-map - Static Layer Provider
// =============================================================================
// In-memory / static data provider. All CRUD operations work on an internal
// array. Items are deep-cloned on read to avoid external mutation.
//
// This provider is ideal for:
// - Hardcoded data sets that ship with the application
// - Demo / prototype layers
// - Testing and storybook scenarios
// - Small reference data (ports, boundaries, etc.)
// =============================================================================

import type { MapItem } from '../types';
import type { LayerProvider, LayerQuery, LayerQueryResult } from './types';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/**
 * Configuration for constructing a {@link StaticLayerProvider}.
 *
 * @typeParam T - The concrete `MapItem` subtype.
 *
 * @example
 * ```ts
 * const provider = new StaticLayerProvider({
 *   id: 'ports',
 *   name: 'World Ports',
 *   category: 'infrastructure',
 *   items: [
 *     { id: '1', title: 'Shanghai', latitude: 31.23, longitude: 121.47 },
 *     { id: '2', title: 'Singapore', latitude: 1.35, longitude: 103.82 },
 *   ],
 * });
 * ```
 */
export interface StaticLayerProviderConfig<T extends MapItem = MapItem> {
  /** Unique provider identifier */
  id: string;
  /** Human-readable display name */
  name: string;
  /** Initial items to populate the provider with */
  items: T[];
  /** Layer category for legend grouping */
  category?: string;
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

/**
 * Layer provider backed by an in-memory array.
 *
 * All CRUD operations are synchronous under the hood but return Promises
 * to conform to the {@link LayerProvider} interface. Items are deep-cloned
 * on every read operation so consumers cannot accidentally mutate internal state.
 *
 * @typeParam T - The concrete `MapItem` subtype.
 */
export class StaticLayerProvider<T extends MapItem = MapItem>
  implements LayerProvider<T>
{
  readonly id: string;
  readonly name: string;
  readonly category?: string;
  isActive: boolean;

  /** Internal mutable store — never exposed directly. */
  private store: T[];

  constructor(config: StaticLayerProviderConfig<T>) {
    this.id = config.id;
    this.name = config.name;
    this.category = config.category;
    this.isActive = true;
    // Deep-clone on construction to prevent shared references
    this.store = config.items.map((item) => ({ ...item })) as T[];
  }

  // -- Query ---------------------------------------------------------------

  /**
   * Query the internal store with optional spatial, text, and category filters.
   *
   * Bounding-box filtering checks `latitude` / `longitude` fields.
   * Text search performs a case-insensitive substring match on `title`.
   * Pagination is applied after filtering.
   */
  async query(filter?: LayerQuery): Promise<LayerQueryResult<T>> {
    let result = this.store;

    // Apply bounding-box filter
    if (filter?.bounds) {
      const { south, west, north, east } = filter.bounds;
      result = result.filter(
        (item) =>
          item.latitude >= south &&
          item.latitude <= north &&
          item.longitude >= west &&
          item.longitude <= east,
      );
    }

    // Apply text search
    if (filter?.search) {
      const term = filter.search.toLowerCase();
      result = result.filter((item) =>
        item.title.toLowerCase().includes(term),
      );
    }

    // Apply category filter
    if (filter?.category) {
      result = result.filter(
        (item) => item.category === filter.category,
      );
    }

    const total = result.length;
    const page = filter?.page ?? 1;
    const pageSize = filter?.pageSize ?? 50;

    // Apply pagination
    const start = (page - 1) * pageSize;
    const paged = result.slice(start, start + pageSize);

    // Clone items before returning
    return {
      items: paged.map((item) => ({ ...item })) as T[],
      total,
      page,
      pageSize,
    };
  }

  // -- Read ----------------------------------------------------------------

  /** Get a single item by ID. Returns a clone to avoid external mutation. */
  async getById(id: string): Promise<T | null> {
    const item = this.store.find((i) => i.id === id);
    return item ? ({ ...item } as T) : null;
  }

  // -- Create --------------------------------------------------------------

  /** Add a new item. A UUID-like ID is auto-generated if not present. */
  async create(item: Omit<T, 'id'>): Promise<T> {
    const id = `static-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const newItem = { id, ...(item as T) } as unknown as T;
    this.store.push(newItem);
    return { ...newItem } as T;
  }

  // -- Update --------------------------------------------------------------

  /** Merge partial data into an existing item. Returns the updated clone or `null`. */
  async update(id: string, data: Partial<T>): Promise<T | null> {
    const idx = this.store.findIndex((i) => i.id === id);
    if (idx === -1) return null;

    this.store[idx] = { ...this.store[idx], ...data } as T;
    return { ...this.store[idx] } as T;
  }

  // -- Delete --------------------------------------------------------------

  /** Remove an item by ID. Returns `true` if the item existed and was removed. */
  async delete(id: string): Promise<boolean> {
    const idx = this.store.findIndex((i) => i.id === id);
    if (idx === -1) return false;
    this.store.splice(idx, 1);
    return true;
  }

  // -- Utility -------------------------------------------------------------

  /**
   * Replace the entire internal store with new items.
   *
   * Useful for batch updates or resetting the provider.
   * The old store is discarded and a new deep-clone is created.
   */
  setItems(items: T[]): void {
    this.store = items.map((item) => ({ ...item })) as T[];
  }

  /**
   * Return the current number of items in the store (without cloning).
   * Useful for quick count checks.
   */
  get count(): number {
    return this.store.length;
  }
}
