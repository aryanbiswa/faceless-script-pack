import type { NextRequest } from 'next/server';

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Also accepts ?secret= for manual triggers. */
export function isCronAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get('authorization') === `Bearer ${secret}` || request.nextUrl.searchParams.get('secret') === secret;
}
