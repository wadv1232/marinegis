// =============================================================================
// @marinegis/geo-map - Layer Provider Registry
// =============================================================================
// Central registry for managing multiple `LayerProvider` instances.
//
// The registry is the single source of truth for which providers are available
// and active. It supports batch operations like querying all active providers
// at once, which is the primary pattern used by the `useLayerProviders` hook.
//
// Usage:
//   const registry = new LayerProviderRegistry();
//   registry.register(staticProvider);
//   registry.register(restProvider);
//   const items = await registry.queryAll({ bounds: ... });
// =============================================================================

import type { MapItem } from '../types';
import type { LayerProvider, LayerQuery } from './types';

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

/**
 * Registry for managing multiple `LayerProvider` instances.
 *
 * Provides CRUD operations on providers themselves (register / unregister / get),
 * activation toggling, and a convenience method to query all active providers
 * and merge their results into a single flat array.
 *
 * @example
 * ```ts
 * const registry = new LayerProviderRegistry();
 *
 * // Register providers
 * registry.register(new StaticLayerProvider({ id: 'ports', name: 'Ports', items: [...] }));
 * registry.register(new RestApiLayerProvider({ id: 'notices', name: 'Notices', baseUrl: '/api/notices' }));
 *
 * // Query all active providers
 * const items = await registry.queryAll({ bounds: { south: 30, west: 110, north: 45, east: 135 } });
 *
 * // Toggle a provider
 * registry.setActive('ports', false);
 *
 * // List providers
 * console.log(registry.getAll());       // all registered providers
 * console.log(registry.getActive());   // only active providers
 * ```
 */
export class LayerProviderRegistry {
  /** Internal map keyed by provider id */
  private providers = new Map<string, LayerProvider>();

  // -- Provider CRUD -------------------------------------------------------

  /**
   * Register a provider. If a provider with the same `id` already exists it
   * will be replaced (unregister + register).
   *
   * @param provider - The provider instance to register
   * @throws {Error} If provider.id is empty
   */
  register(provider: LayerProvider): void {
    if (!provider.id) {
      throw new Error('LayerProviderRegistry: provider.id must not be empty');
    }
    this.providers.set(provider.id, provider);
  }

  /**
   * Unregister a provider by its `id`. Does nothing if the id is not found.
   *
   * @param id - The provider identifier to remove
   * @returns `true` if a provider was removed, `false` if not found
   */
  unregister(id: string): boolean {
    return this.providers.delete(id);
  }

  /**
   * Get a single provider by its `id`.
   *
   * @param id - The provider identifier
   * @returns The provider instance, or `undefined` if not found
   */
  get(id: string): LayerProvider | undefined {
    return this.providers.get(id);
  }

  /**
   * Get all registered providers (active and inactive).
   *
   * @returns Array of all registered providers
   */
  getAll(): LayerProvider[] {
    return Array.from(this.providers.values());
  }

  /**
   * Get only the active providers.
   *
   * @returns Array of providers where `isActive === true`
   */
  getActive(): LayerProvider[] {
    return this.getAll().filter((p) => p.isActive);
  }

  /**
   * Clear all registered providers.
   */
  clear(): void {
    this.providers.clear();
  }

  // -- Activation ----------------------------------------------------------

  /**
   * Set the active state of a provider.
   *
   * @param id - The provider identifier
   * @param active - `true` to activate, `false` to deactivate
   * @returns `true` if the provider was found and updated, `false` otherwise
   */
  setActive(id: string, active: boolean): boolean {
    const provider = this.providers.get(id);
    if (!provider) return false;
    provider.isActive = active;
    return true;
  }

  // -- Batch Query ---------------------------------------------------------

  /**
   * Query all active providers and merge results into a single flat array.
   *
   * Each active provider's `query()` method is called with the same filter.
   * Results are concatenated and returned as a single `MapItem[]`.
   *
   * Providers that throw during query are silently skipped, so a failing
   * provider does not prevent others from contributing data.
   *
   * @param filter - Optional query filters applied to every provider
   * @returns A flat array of `MapItem` objects from all active providers
   *
   * @example
   * ```ts
   * // Query all active providers with a bounding box
   * const items = await registry.queryAll({
   *   bounds: { south: 30, west: 110, north: 45, east: 135 },
   * });
   *
   * // Query all without filters
   * const allItems = await registry.queryAll();
   * ```
   */
  async queryAll(filter?: LayerQuery): Promise<MapItem[]> {
    const active = this.getActive();
    const results = await Promise.allSettled(
      active.map((provider) => provider.query(filter)),
    );

    const items: MapItem[] = [];

    for (const result of results) {
      if (result.status === 'fulfilled') {
        items.push(...result.value.items);
      }
      // Silently skip rejected providers — they can be logged in a consumer's error handler
    }

    return items;
  }

  // -- Utility -------------------------------------------------------------

  /**
   * Check whether a provider with the given `id` is registered.
   *
   * @param id - The provider identifier
   * @returns `true` if a provider with this id exists
   */
  has(id: string): boolean {
    return this.providers.has(id);
  }

  /**
   * Get the number of registered providers.
   */
  get size(): number {
    return this.providers.size;
  }
}
