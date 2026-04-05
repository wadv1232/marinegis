// ============================================
// Maritime GIS - Parser Registry
// ============================================
// Maritime parser registry for managing SourceParser instances.
// Re-exports the module's generic ParserRegistry for advanced use,
// and provides a maritime-specific registry that works with SourceParser.

// ─── Re-export module's generic registry ─────────────────────────
export { ParserRegistry, parserRegistry as genericParserRegistry } from '@marinegis/data-crawler';

// ─── Maritime-Specific Registry ──────────────────────────────────
// Kept separate because SourceParser (returns SourceParserResult with `notices`)
// is structurally incompatible with DataParser (returns ParserResult with `items`).

import type { SourceParser, SourceConfig } from './types';

class MaritimeParserRegistry {
  private parsers: Map<string, SourceParser> = new Map();

  /**
   * Register a parser instance for a given type.
   * @param parser - The parser instance to register
   * @throws Error if a parser with the same type is already registered
   */
  register(parser: SourceParser): void {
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
  getParser(type: string): SourceParser | undefined {
    return this.parsers.get(type);
  }

  /**
   * Resolve the appropriate parser for a source configuration.
   * Looks up by sourceType first, then falls back to matching
   * against parser's supportedTypes.
   * @param config - The source configuration
   * @returns The best matching parser, or undefined
   */
  resolveParser(config: SourceConfig): SourceParser | undefined {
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
   * Get all registered parser types.
   * @returns Array of registered parser type strings
   */
  getSupportedTypes(): string[] {
    return Array.from(this.parsers.keys());
  }

  /**
   * Get all registered parsers.
   * @returns Array of all registered SourceParser instances
   */
  getAllParsers(): SourceParser[] {
    return Array.from(this.parsers.values());
  }

  /**
   * Check if a parser is registered for the given type.
   * @param type - The parser type to check
   * @returns true if registered
   */
  has(type: string): boolean {
    return this.parsers.has(type);
  }

  /**
   * Get the number of registered parsers.
   */
  get size(): number {
    return this.parsers.size;
  }

  /**
   * Remove a parser by type.
   * @param type - The parser type to unregister
   * @returns true if the parser was removed, false if not found
   */
  unregister(type: string): boolean {
    return this.parsers.delete(type);
  }

  /**
   * Clear all registered parsers.
   */
  clear(): void {
    this.parsers.clear();
  }
}

// ─── Singleton Instance ─────────────────────────────────────────

/**
 * Global maritime parser registry singleton.
 * Import this instance and register parsers at module load time.
 */
export const parserRegistry = new MaritimeParserRegistry();
