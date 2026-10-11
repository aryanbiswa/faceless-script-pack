import type { SupabaseClient } from '@supabase/supabase-js';

/** Remove secrets and tokens that can appear inside URLs or provider error messages. */
export const redact = (s: string) =>
  s.replace(/(secret|token|key)=([^&\s"'\\]+)/gi, '$1=***').replace(/apify_api_[A-Za-z0-9]+/g, 'apify_api_***').replace(/sb_secret_[A-Za-z0-9_-]+/g, 'sb_secret_***');

export async function logJob(db: SupabaseClient, jobType: string, message: string, level: 'info' | 'warn' | 'error' = 'info', refId?: string) {
  const clean = redact(message).slice(0, 2000);
  const line = `[${jobType}] ${clean}`;
  if (level === 'error') console.error(line);
  else console.log(line);
  await db.from('job_logs').insert({ job_type: jobType, message: clean, level, ref_id: refId ?? null });
}
