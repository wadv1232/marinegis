// =============================================================================
// @marinegis/geo-map - Provider Barrel Exports
// =============================================================================

export type {
  LayerProvider,
  LayerQuery,
  LayerQueryResult,
  RestApiProviderConfig,
} from './types';

export type { StaticLayerProviderConfig } from './static-provider';
export { StaticLayerProvider } from './static-provider';

export { RestApiLayerProvider } from './rest-api-provider';

export { LayerProviderRegistry } from './registry';
