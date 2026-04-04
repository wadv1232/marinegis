// =============================================================================
// @marinegis/geo-map - Class Name Utility
// =============================================================================
// Simple class name merge utility. Extracted to a shared location to avoid
// duplication across GeoMap, MapToolbar, and MapLegend components.
// =============================================================================

/**
 * Merge class names, filtering out falsy values.
 *
 * A lightweight alternative to `clsx`/`classnames` for components that
 * must remain zero-dependency.
 *
 * @param classes - Class name strings or falsy values
 * @returns Merged class name string
 *
 * @example
 * ```ts
 * cn('base', condition && 'active', null, undefined);
 * // 'base active'
 * ```
 */
export function cn(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(' ');
}
