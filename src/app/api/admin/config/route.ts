import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

const CONFIG_PATH = path.join(process.cwd(), 'db', 'system-config.json');

const DEFAULT_CONFIG = {
  defaultNoticeLimit: 200,
  mapDefaultCenter: [10.0, 105.0],
  mapDefaultZoom: 3,
  crawlTimeoutMs: 120000,
  crawlMaxItems: 50,
  crawlRetryCount: 2,
  crawlRetryDelayMs: 30000,
};

async function readConfig() {
  try {
    const raw = await fs.readFile(CONFIG_PATH, 'utf-8');
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

async function writeConfig(config: Record<string, unknown>) {
  await fs.mkdir(path.dirname(CONFIG_PATH), { recursive: true });
  await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
}

export async function GET() {
  try {
    const config = await readConfig();
    return NextResponse.json({ success: true, config });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      return NextResponse.json(
        { success: false, error: 'Request body must be a non-empty object' },
        { status: 400 },
      );
    }

    const currentConfig = await readConfig();
    const updatedConfig = { ...currentConfig, ...body };
    await writeConfig(updatedConfig);

    return NextResponse.json({ success: true, config: updatedConfig });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
