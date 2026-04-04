/**
 * seed-map-layers.ts
 * Seeds default tile layers and overlay layers into the database on first run.
 * Called by /api/map/config and /api/admin/map-overlay-layers endpoints.
 */

import { db } from '@/lib/db';

let seeded = false;

export async function seedMapLayers() {
  if (seeded) return;

  try {
    const existingCount = await db.mapTileLayer.count();
    if (existingCount > 0) {
      seeded = true;
      return;
    }

    // Default base tile layers
    const baseLayers = [
      {
        name: 'ESRI Ocean Basemap',
        layerType: 'base',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Esri, NAVTEQ, USGS',
        maxZoom: 18,
        minZoom: 0,
        opacity: 1,
        isActive: true,
        isDefault: true,
        sortOrder: 0,
        subdomains: '',
        previewUrl: '',
        group: 'nautical',
      },
      {
        name: 'OpenStreetMap',
        layerType: 'base',
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
        minZoom: 0,
        opacity: 1,
        isActive: true,
        isDefault: false,
        sortOrder: 1,
        subdomains: 'abc',
        previewUrl: '',
        group: 'standard',
      },
      {
        name: 'CartoDB Dark',
        layerType: 'base',
        url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        attribution: '&copy; CartoDB &copy; OSM contributors',
        maxZoom: 20,
        minZoom: 0,
        opacity: 1,
        isActive: true,
        isDefault: false,
        sortOrder: 2,
        subdomains: 'abcd',
        previewUrl: '',
        group: 'dark',
      },
      {
        name: 'CartoDB Positron',
        layerType: 'base',
        url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
        attribution: '&copy; CartoDB &copy; OSM contributors',
        maxZoom: 20,
        minZoom: 0,
        opacity: 1,
        isActive: true,
        isDefault: false,
        sortOrder: 3,
        subdomains: 'abcd',
        previewUrl: '',
        group: 'standard',
      },
      {
        name: 'ESRI World Imagery',
        layerType: 'base',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Esri, Maxar, Earthstar Geographics',
        maxZoom: 18,
        minZoom: 0,
        opacity: 1,
        isActive: true,
        isDefault: false,
        sortOrder: 4,
        subdomains: '',
        previewUrl: '',
        group: 'satellite',
      },
      {
        name: 'OpenTopoMap',
        layerType: 'base',
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        attribution: '&copy; OpenTopoMap (CC-BY-SA)',
        maxZoom: 17,
        minZoom: 0,
        opacity: 1,
        isActive: true,
        isDefault: false,
        sortOrder: 5,
        subdomains: 'abc',
        previewUrl: '',
        group: 'topographic',
      },
    ];

    // Default overlay tile layers
    const overlayLayers = [
      {
        name: 'OpenSeaMap Seamarks',
        layerType: 'overlay',
        url: 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png',
        attribution: '&copy; OpenSeaMap contributors',
        maxZoom: 18,
        minZoom: 0,
        opacity: 0.9,
        isActive: true,
        isDefault: false,
        sortOrder: 10,
        subdomains: '',
        previewUrl: '',
        group: 'nautical',
      },
    ];

    // Default overlay data providers
    const overlayProviders = [
      {
        name: 'Maritime Notices',
        providerType: 'static',
        config: JSON.stringify({ category: '', searchFields: ['title', 'summary', 'seaArea'] }),
        category: 'Maritime',
        iconColor: '#06b6d4',
        icon: 'circle',
        isActive: true,
        isDefault: true,
        sortOrder: 0,
        clusteringEnabled: true,
        clusterRadius: 40,
        visibleByDefault: true,
      },
    ];

    await db.mapTileLayer.createMany({ data: baseLayers });
    await db.mapTileLayer.createMany({ data: overlayLayers });
    await db.mapOverlayLayer.createMany({ data: overlayProviders });

    seeded = true;
    console.log(`[seed-map-layers] Seeded ${baseLayers.length} base layers, ${overlayLayers.length} overlay tile layers, ${overlayProviders.length} overlay providers`);
  } catch (error) {
    console.error('[seed-map-layers] Seed failed:', error);
  }
}
