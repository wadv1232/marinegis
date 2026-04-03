// ============================================
// @marinegis/data-crawler - Parser Registry
// ============================================
// Centralized registry for managing data parsers.
// Parsers register themselves by type, and the registry
// provides lookup, enumeration, and lifecycle management.

import type { DataParser, SourceConfig } from './types';

// ─── Parser Registry Class ──────────────────────────────────────

/**
 * Central registry for data parsers.
 *
 * Parsers register themselves by a unique type string. The registry supports:
 * - Direct lookup by type
 * - Automatic resolution based on source configuration
 * - Enumeration of all registered parsers
 * - Registration and unregistration lifecycle
 *
 * @example
 * ```ts
 * const registry = new ParserRegistry();
 * registry.register(new WebpageParser());
 * const parser = registry.resolveParser(mySourceConfig);
 * ```
 */
class ParserRegistry {
  private parsers: Map<string, DataParser> = new Map();

  /**
   * Register a parser instance for its declared type.
   * @param parser - The parser instance to register
   * @throws Error if a parser with the same type is already registered
   */
  register(parser: DataParser): void {
    if (this.parsers.has(parser.type)) {
      throw new Error(
        `Parser for type "${parser.type}" is already registered by "${this.parsers.get(parser.type)!.name}".`,
      );
    }
    this.parsers.set(parser.type, parser);
  }

  /**
   * Get a parser by its type identifier.
   * @param type - The parser type to look up
   * @returns The parser instance, or undefined if not found
   */
  getParser(type: string): DataParser | undefined {
    return this.parsers.get(type);
  }

  /**
   * Resolve the appropriate parser for a source configuration.
   *
   * Resolution strategy:
   * 1. Direct match: looks for a parser whose `type` equals `config.sourceType`
   * 2. Fallback match: iterates all parsers and returns the first whose
   *    `supportedTypes` array includes `config.sourceType`
   *
   * @param config - The source configuration to resolve a parser for
   * @returns The best matching parser, or undefined if none found
   */
  resolveParser(config: SourceConfig): DataParser | undefined {
    // Direct match by source type
    const directMatch = this.parsers.get(config.sourceType);
    if (directMatch) return directMatch;

    // Fall back: find a parser that declares support for this source type
    for (const parser of this.parsers.values()) {
      if (parser.supportedTypes.includes(config.sourceType)) {
        return parser;
      }
    }

    return undefined;
  }

  /**
   * Get all registered parser type identifiers.
   * @returns Array of registered type strings
   */
  getSupportedTypes(): string[] {
    return Array.from(this.parsers.keys());
  }

  /**
   * Get all registered parser instances.
   * @returns Array of all registered DataParser instances
   */
  getAllParsers(): DataParser[] {
    return Array.from(this.parsers.values());
  }

  /**
   * Check if a parser is registered for the given type.
   * @param type - The parser type to check
   * @returns true if a parser is registered for this type
   */
  has(type: string): boolean {
    return this.parsers.has(type);
  }

  /**
   * Get the number of currently registered parsers.
   */
  get size(): number {
    return this.parsers.size;
  }

  /**
   * Remove a parser by type identifier.
   * @param type - The parser type to unregister
   * @returns true if the parser was found and removed, false otherwise
   */
  unregister(type: string): boolean {
    return this.parsers.delete(type);
  }

  /**
   * Remove all registered parsers.
   */
  clear(): void {
    this.parsers.clear();
  }
}

// ─── Singleton Instance ─────────────────────────────────────────

/**
 * Global parser registry singleton.
 * Import this instance and register parsers at module load time.
 *
 * @example
 * ```ts
 * import { parserRegistry } from './registry';
 * import { WebpageParser } from './parsers/webpage-parser';
 *
 * parserRegistry.register(new WebpageParser());
 * ```
 */
export const parserRegistry = new ParserRegistry();

export { ParserRegistry };
