import { createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';

// Public forms (free sample, business removal) are the only unauthenticated writes. They're limited per visitor and
// carry a hidden "website" field that people never see but form-filling bots do. IPs are stored only as a salted hash.

export function clientIp(request: NextRequest): string {
  return (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim();
}

export function ipHash(request: NextRequest): string {
  const salt = process.env.APP_ENCRYPTION_KEY ?? process.env.CRON_SECRET ?? 'daure';
  return createHash('sha256').update(`${salt}:${clientIp(request)}`).digest('hex').slice(0, 32);
}

/** The hidden trap field: real visitors leave it empty. */
export const isBot = (body: Record<string, unknown>) => String(body.website_url ?? '').trim() !== '';

/** Only same-site form posts (blocks other sites from submitting on a visitor's behalf). */
export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true; // non-browser clients; still rate limited
  try { return new URL(origin).host === request.nextUrl.host; } catch { return false; }
}
