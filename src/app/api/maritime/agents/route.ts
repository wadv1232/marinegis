import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET() {
  try {
    const agents = await db.maritimeAgent.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      agents: agents.map((a) => ({
        ...a,
        lastRunAt: a.lastRunAt?.toISOString() ?? null,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Failed to fetch agents:', error);
    return NextResponse.json({ error: 'Failed to fetch agents' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, country, organization, description, sourceType, sourceId, searchConfig } = body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ success: false, error: 'Agent name is required' }, { status: 400 });
    }

    let finalConfig = searchConfig || '{}';
    let finalCountry = country || '';
    let finalOrg = organization || '';
    let finalDesc = description || '';
    let finalSourceType = sourceType || 'web_search';

    // If sourceId provided, fetch predefined source config
    if (sourceId) {
      try {
        const res = await fetch('http://localhost:3003/api/sources');
        const data = await res.json();
        if (data.success && data.sources?.[sourceId]) {
          const src = data.sources[sourceId];
          finalConfig = JSON.stringify(src.searchConfig);
          finalCountry = finalCountry || src.country || '';
          finalOrg = finalOrg || src.organization || '';
          finalDesc = finalDesc || src.description || '';
          finalSourceType = src.sourceType || finalSourceType;
          // Embed sourceId in config for run endpoint
          const configObj = JSON.parse(finalConfig);
          configObj.sourceId = sourceId;
          finalConfig = JSON.stringify(configObj);
        }
      } catch {
        // fallback to provided config
      }
    }

    const agent = await db.maritimeAgent.create({
      data: {
        name: name.trim(),
        country: finalCountry,
        organization: finalOrg,
        description: finalDesc,
        sourceType: finalSourceType,
        searchConfig: finalConfig,
        status: 'active',
      },
    });

    return NextResponse.json({
      agent: {
        ...agent,
        lastRunAt: agent.lastRunAt?.toISOString() ?? null,
        createdAt: agent.createdAt.toISOString(),
        updatedAt: agent.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Failed to create agent:', error);
    return NextResponse.json({ error: 'Failed to create agent' }, { status: 500 });
  }
}
