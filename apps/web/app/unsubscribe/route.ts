import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase';
import { esc } from '@/lib/email';
import { BRAND } from '@/lib/brand';
import { unsubscribe, unsubscribeToken } from '@/lib/sample-followups';

// GET shows a confirm button (link scanners in inboxes open links, so GET must not unsubscribe by itself).
// POST unsubscribes: the button, or a mail app's one-click unsubscribe (RFC 8058).

const page = (title: string, body: string) =>
  new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="robots" content="noindex"></head>
<body style="margin:0;background:#f3f2ef;font-family:Arial,Helvetica,sans-serif;color:#1b1a18"><div style="max-width:440px;margin:80px auto;padding:28px;background:#fff;border:1px solid #e6e3de;border-radius:12px">
<h1 style="font-size:20px;margin:0 0 10px">${esc(title)}</h1>${body}</div></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  );

function read(request: NextRequest) {
  const email = (request.nextUrl.searchParams.get('e') ?? '').trim().toLowerCase();
  const token = request.nextUrl.searchParams.get('t') ?? '';
  return { email, valid: !!email && token === unsubscribeToken(email) };
}

export async function GET(request: NextRequest) {
  const { email, valid } = read(request);
  if (!valid) return page('Link not valid', '<p style="color:#57534e">This unsubscribe link is incomplete. Reply "stop" to any of our emails and we will remove you.</p>');
  return page(
    `Unsubscribe ${email}?`,
    `<p style="color:#57534e">You won't get any more emails from ${esc(BRAND)} about your free sample.</p>
<form method="post"><button type="submit" style="background:#c04e0b;color:#fff;border:0;border-radius:8px;padding:10px 16px;font-weight:600;font-size:14px;cursor:pointer">Unsubscribe</button></form>`,
  );
}

export async function POST(request: NextRequest) {
  const { email, valid } = read(request);
  if (!valid) return page('Link not valid', '<p style="color:#57534e">Reply "stop" to any of our emails and we will remove you.</p>');
  await unsubscribe(createAdminClient(), email);
  return page('You are unsubscribed', `<p style="color:#57534e">${esc(email)} won't get any more of these emails.</p>`);
}
