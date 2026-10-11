import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase';
import { logJob } from '@/lib/log';
import { ingestRun } from '@/lib/runs';

export const maxDuration = 300;

// Apify calls this when a run we started finishes (ad-hoc webhook set in startActorRun).
export async function POST(request: NextRequest) {
  const secret = request.nextUrl.searchParams.get('secret');
  if (!process.env.APIFY_WEBHOOK_SECRET || secret !== process.env.APIFY_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const payload = await request.json().catch(() => null);
  const runId = payload?.resource?.id ?? payload?.eventData?.actorRunId;
  if (!runId) return NextResponse.json({ error: 'no run id' }, { status: 400 });

  const db = createAdminClient();
  try {
    const result = await ingestRun(db, runId);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    await logJob(db, 'ingest', `Webhook ingest failed for ${runId}: ${(err as Error).message}`, 'error');
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
