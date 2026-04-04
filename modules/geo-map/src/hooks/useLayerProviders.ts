'use client';

// =============================================================================
// @marinegis/geo-map - useLayerProviders Hook
// =============================================================================
// React hook that wraps a `LayerProviderRegistry` and auto-queries all active
// providers whenever the filter changes.
//
// Returns { items, loading, error, refetch, providers } so consumers can
// bind the result directly to `<GeoMap items={items} />`.
// =============================================================================

import { useCallback, useEffect, useRef, useState } from 'react';

import type { MapItem } from '../types';
import type { LayerQuery } from '../providers/types';
import type { LayerProviderRegistry } from '../providers/registry';

// ---------------------------------------------------------------------------
// Return Type
// ---------------------------------------------------------------------------

/**
 * Return value of the {@link useLayerProviders} hook.
 */
export interface UseLayerProvidersResult {
  /** Flattened array of items from all active providers */
  items: MapItem[];
  /** Whether a query is currently in-flight */
  loading: boolean;
  /** Error from the most recent query, or `null` */
  error: Error | null;
  /** Manually trigger a re-query with the current filter */
  refetch: () => void;
  /** The registry instance passed to the hook (for direct provider access) */
  providers: LayerProviderRegistry;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * React hook that queries all active providers in a registry.
 *
 * - Auto-queries on mount and whenever the `filter` reference changes.
 * - Concurrent queries from a previous filter are discarded if a new one starts.
 * - Failed individual providers are silently skipped (same as `registry.queryAll`).
 * - Exposes `refetch()` for manual refresh.
 *
 * @param registry - The `LayerProviderRegistry` to query
 * @param filter - Optional query filters. When this reference changes, a new query fires.
 * @returns An object with `items`, `loading`, `error`, `refetch`, and `providers`
 *
 * @example
 * ```tsx
 * const registry = useRef(new LayerProviderRegistry()).current;
 * registry.register(new StaticLayerProvider({ id: 'ports', name: 'Ports', items: portData }));
 *
 * const { items, loading, error, refetch } = useLayerProviders(registry, {
 *   bounds: { south: 30, west: 110, north: 45, east: 135 },
 * });
 *
 * if (loading) return <Spinner />;
 * if (error)   return <ErrorMessage error={error} />;
 *
 * return <GeoMap items={items} />;
 * ```
 */
export function useLayerProviders(
  registry: LayerProviderRegistry,
  filter?: LayerQuery,
): UseLayerProvidersResult {
  const [items, setItems] = useState<MapItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Keep a stable ref to the latest filter so the effect always sees the current one
  const filterRef = useRef(filter);
  filterRef.current = filter;

  // Incremented on every query start; stale queries check this before setting state
  const versionRef = useRef(0);

  /**
   * Execute the query. Skipped if the returned version is stale.
   */
  const doQuery = useCallback(async (version: number) => {
    setLoading(true);
    setError(null);

    try {
      const result = await registry.queryAll(filterRef.current);

      // Discard stale results
      if (version !== versionRef.current) return;

      setItems(result);
    } catch (err) {
      // Discard stale errors
      if (version !== versionRef.current) return;

      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      // Only clear loading if this is still the latest query
      if (version === versionRef.current) {
        setLoading(false);
      }
    }
  }, [registry]);

  /**
   * Auto-query on mount and when the filter object changes.
   * We stringify the filter to detect meaningful changes (deep equality).
   */
  useEffect(() => {
    const version = ++versionRef.current;
    void doQuery(version);
  }, [filter, doQuery]);

  /**
   * Manual refetch — increments version to invalidate any in-flight query.
   */
  const refetch = useCallback(() => {
    const version = ++versionRef.current;
    void doQuery(version);
  }, [doQuery]);

  return { items, loading, error, refetch, providers: registry };
}
