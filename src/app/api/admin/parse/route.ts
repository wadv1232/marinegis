// ============================================
// Maritime GIS - Parse API Endpoint
// ============================================
// POST /api/admin/parse
// Accepts: { sourceId: string, preview?: boolean }
// Returns: SourceParserResult with parsed notices

import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { parserRegistry } from '@/lib/parsers';
import type { SourceConfig, SourceParserResult } from '@/lib/parsers/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { sourceId, preview } = body as { sourceId?: string; preview?: boolean };

    if (!sourceId || typeof sourceId !== 'string') {
      return NextResponse.json(
        { success: false, error: 'sourceId is required' },
        { status: 400 },
      );
    }

    // Fetch source from database
    const source = await db.dataSource.findUnique({
      where: { id: sourceId },
    });

    if (!source) {
      return NextResponse.json(
        { success: false, error: '数据源不存在' },
        { status: 404 },
      );
    }

    // Build SourceConfig from database record
    let crawlConfig: Record<string, unknown> = {};
    if (source.crawlConfig) {
      try {
        crawlConfig =
          typeof source.crawlConfig === 'string'
            ? JSON.parse(source.crawlConfig)
            : (source.crawlConfig as Record<string, unknown>);
      } catch {
        crawlConfig = {};
      }
    }

    const config: SourceConfig = {
      id: source.id,
      name: source.name,
      country: source.country || '',
      region: source.region || '',
      organization: source.organization || '',
      sourceType: source.sourceType as SourceConfig['sourceType'],
      baseUrl: source.baseUrl || '',
      crawlConfig,
      enabled: source.enabled,
    };

    // Resolve parser
    const parser = parserRegistry.resolveParser(config);
    if (!parser) {
      return NextResponse.json(
        {
          success: false,
          error: `No parser registered for source type "${config.sourceType}"`,
          availableTypes: parserRegistry.getSupportedTypes(),
        },
        { status: 400 },
      );
    }

    // Execute parse with options
    const result: SourceParserResult = await parser.parse(config, {
      previewLimit: preview ? 3 : 0, // 0 = no limit
      maxItems: preview ? 3 : 50,
      skipGeoExtraction: preview,
      skipEnrichment: preview,
      timeoutMs: 120000,
    });

    // Update source lastCrawlAt on success
    if (result.success) {
      await db.dataSource.update({
        where: { id: source.id },
        data: { lastCrawlAt: new Date() },
      });
    }

    return NextResponse.json({
      success: true,
      source: {
        id: source.id,
        name: source.name,
        sourceType: source.sourceType,
      },
      preview: !!preview,
      result,
    });
  } catch (error) {
    console.error('[POST /api/admin/parse]', error);
    const message = error instanceof Error ? error.message : '解析失败';
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}

export async function GET() {
  try {
    // Return registry info — available parsers and their supported types
    const parsers = parserRegistry.getAllParsers().map((p) => ({
      type: p.type,
      name: p.name,
      supportedTypes: p.supportedTypes,
    }));

    return NextResponse.json({
      success: true,
      registry: {
        totalParsers: parsers.length,
        parsers,
      },
    });
  } catch (error) {
    console.error('[GET /api/admin/parse]', error);
    return NextResponse.json(
      { success: false, error: '获取解析器注册信息失败' },
      { status: 500 },
    );
  }
}
