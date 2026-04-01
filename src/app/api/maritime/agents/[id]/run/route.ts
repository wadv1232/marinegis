import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const agent = await db.maritimeAgent.findUnique({ where: { id } });

    if (!agent) {
      return NextResponse.json({ success: false, error: 'Agent not found' }, { status: 404 });
    }

    // Update agent status to running
    await db.maritimeAgent.update({
      where: { id },
      data: { status: 'running' },
    });

    let newNotices = 0;
    let hasError = false;
    let errorMessage = '';

    try {
      // Build agent config from stored searchConfig
      const defaultSearchConfig = {
        keywords: [],
        regions: [],
        noticeTypes: [],
        languages: ['en'],
      };

      let searchConfig = { ...defaultSearchConfig };

      try {
        const parsed = JSON.parse(agent.searchConfig);
        if (parsed.keywords || parsed.regions || parsed.noticeTypes) {
          searchConfig = {
            ...searchConfig,
            ...parsed,
          };
        }
      } catch {
        // keep defaults
      }

      // Call maritime-agent service
      const agentConfig = {
        name: agent.name,
        country: agent.country,
        organization: agent.organization,
        description: agent.description,
        sourceType: agent.sourceType,
        searchConfig,
      };

      let runUrl = 'http://localhost:3003/api/run-custom';
      let fetchOptions: RequestInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(agentConfig),
      };

      // If agent has sourceId, use predefined source
      let sourceId: string | undefined;
      try {
        const parsed2 = JSON.parse(agent.searchConfig);
        sourceId = parsed2?.sourceId;
      } catch { /* no sourceId */ }
      if (sourceId) {
        runUrl = `http://localhost:3003/api/run/${encodeURIComponent(sourceId)}`;
        fetchOptions = { method: 'POST' };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 120000); // 2min timeout

      const res = await fetch(runUrl, {
        ...fetchOptions,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        throw new Error(`Agent service returned ${res.status}`);
      }

      const result = await res.json();

      if (result.success && Array.isArray(result.notices)) {
        // Insert notices into database
        for (const notice of result.notices) {
          try {
            await db.maritimeNotice.create({
              data: {
                agentId: agent.id,
                noticeType: notice.noticeType || 'navigational_warning',
                title: String(notice.title || '').substring(0, 500),
                summary: String(notice.summary || '').substring(0, 1000),
                content: String(notice.content || '').substring(0, 5000),
                sourceUrl: String(notice.sourceUrl || ''),
                sourceName: String(notice.sourceName || agent.organization || agent.name),
                referenceId: String(notice.referenceId || ''),
                publishedAt: notice.publishedAt ? new Date(notice.publishedAt) : null,
                fetchedAt: new Date(),
                latitude: notice.latitude ?? null,
                longitude: notice.longitude ?? null,
                geoType: notice.geoType || 'point',
                geojson: notice.geojson ? JSON.stringify(notice.geojson) : '{}',
                region: String(notice.region || agent.country || ''),
                subRegion: notice.subRegion || '',
                seaArea: String(notice.seaArea || ''),
                country: String(notice.country || agent.country || ''),
                severity: notice.severity || 'advisory',
                status: 'active',
                keywords: Array.isArray(notice.keywords) ? JSON.stringify(notice.keywords) : '[]',
                confidence: typeof notice.confidence === 'number' ? notice.confidence : 0.5,
              },
            });
            newNotices++;
          } catch (insertErr) {
            console.error('Failed to insert notice:', insertErr);
          }
        }

        // Audit log
        await db.auditLog.create({
          data: {
            agentId: agent.id,
            action: 'fetched',
            level: 'info',
            details: JSON.stringify({
              source: agent.name,
              totalFetched: result.notices.length,
              inserted: newNotices,
              elapsedMs: result.elapsedMs,
            }),
          },
        });
      }
    } catch (runError) {
      hasError = true;
      errorMessage = runError instanceof Error ? runError.message : 'Agent run failed';
      console.error('Agent run error:', errorMessage);
    }

    // Update agent after run
    await db.maritimeAgent.update({
      where: { id },
      data: {
        status: hasError ? 'error' : 'active',
        lastRunAt: new Date(),
        lastRunStatus: hasError ? 'error' : 'success',
        lastRunError: errorMessage,
        noticeCount: { increment: newNotices },
      },
    });

    return NextResponse.json({
      success: !hasError,
      newNotices,
      message: hasError
        ? `运行出错: ${errorMessage}`
        : `采集完成，新增 ${newNotices} 条通告`,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to run agent';
    console.error('Agent run failed:', msg);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
