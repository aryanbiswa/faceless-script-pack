import { NextResponse, type NextRequest } from 'next/server';
import { isCronAuthorized } from '@/lib/cron';
import { createAdminClient } from '@/lib/supabase';
import { runSampleFollowups } from '@/lib/sample-followups';

export const maxDuration = 300;

// Daily at 14:00 UTC (morning in the US): follow up with people who asked for free samples, every few days.
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const result = await runSampleFollowups(createAdminClient());
  return NextResponse.json({ ok: true, ...result });
}
