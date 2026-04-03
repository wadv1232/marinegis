'use client';

import { useEffect } from 'react';
import L from 'leaflet';

/**
 * Hook that automatically invalidates Leaflet map size when the container resizes.
 *
 * Uses a `ResizeObserver` with `requestAnimationFrame` debouncing to efficiently
 * handle:
 * - Sidebar collapse / expand
 * - Window resize
 * - Responsive layout changes
 * - Panel slide-in / slide-out animations
 *
 * @param mapRef - React ref holding the Leaflet `L.Map` instance
 * @param containerRef - React ref holding the HTML div element that contains the map
 *
 * @example
 * ```tsx
 * const mapRef = useRef<L.Map | null>(null);
 * const containerRef = useRef<HTMLDivElement | null>(null);
 *
 * useMapResize(mapRef, containerRef);
 * ```
 */
export function useMapResize(
  mapRef: React.RefObject<L.Map | null>,
  containerRef: React.RefObject<HTMLDivElement | null>,
): void {
  useEffect(() => {
    const container = containerRef.current;
    const map = mapRef.current;
    if (!container || !map) return;

    let rafId: number | null = null;

    const observer = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        map.invalidateSize();
        rafId = null;
      });
    });

    observer.observe(container);

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [mapRef, containerRef]);
}
