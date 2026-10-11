import type { SupabaseClient } from '@supabase/supabase-js';

export async function logJob(db: SupabaseClient, jobType: string, message: string, level: 'info' | 'warn' | 'error' = 'info', refId?: string) {
  const line = `[${jobType}] ${message}`;
  if (level === 'error') console.error(line);
  else console.log(line);
  await db.from('job_logs').insert({ job_type: jobType, message, level, ref_id: refId ?? null });
}
