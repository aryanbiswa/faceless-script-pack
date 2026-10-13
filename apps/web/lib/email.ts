import { formatDay, tidyOpener } from './format';
import { BRAND } from './brand';

/** Minimal Resend sender (REST). Returns ok: false instead of throwing when email isn't configured. */
export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  opts: { text?: string; headers?: Record<string, string>; fromName?: string } = {},
): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: 'RESEND_API_KEY not set' };
  let from = process.env.EMAIL_FROM ?? `${BRAND} <onboarding@resend.dev>`;
  // "Aryan from Daure <support@daure.in>": a person's name on follow-ups, same sending address.
  if (opts.fromName) from = `${opts.fromName} <${from.match(/<([^>]+)>/)?.[1] ?? from}>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, html, ...(opts.text ? { text: opts.text } : {}), ...(opts.headers ? { headers: opts.headers } : {}) }),
  });
  if (!res.ok) return { ok: false, error: `Resend ${res.status}: ${(await res.text()).slice(0, 200)}` };
  return { ok: true };
}

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const cell = 'padding:10px 8px;border-bottom:1px solid #e6e3de;vertical-align:top';

export function leadsTableHtml(leads: any[]): string {
  const rows = leads
    .map((l) => {
      const latest = l.raw?.lastAdSeen ? `<br><span style="color:#858079;font-size:12px">latest ad ${esc(formatDay(l.raw.lastAdSeen))}</span>` : '';
      const ads = Number(l.raw?.adsCount ?? 0);
      // No public inbox: point to the next best way to reach them instead of a dead end.
      const contact = l.email
        ? `<a href="mailto:${esc(l.email)}" style="color:#1b1a18">${esc(l.email)}</a>`
        : l.raw?.instagram
          ? `<a href="${esc(l.raw.instagram)}" style="color:#c04e0b">Instagram DM</a>`
          : `<a href="${esc(String(l.website ?? '').replace(/\/$/, ''))}/pages/contact" style="color:#c04e0b">Contact form</a>`;
      return `<tr>
  <td style="${cell}"><b>${esc(l.company)}</b><br><a href="${esc(l.website)}" style="color:#c04e0b">${esc(String(l.website ?? '').replace(/^https?:\/\//, ''))}</a></td>
  <td style="${cell}">${ads} ${ads === 1 ? 'ad' : 'ads'}${latest}</td>
  <td style="${cell}">${contact}</td>
  <td style="${cell};font-size:13px;color:#57534e">${esc(tidyOpener(l.personalized_opener))}</td>
</tr>`;
    })
    .join('');
  return `<table style="border-collapse:collapse;width:100%;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1b1a18">
<tr style="text-align:left;background:#faf9f7;color:#858079;font-size:12px"><th style="padding:8px">Brand</th><th style="padding:8px">Ads</th><th style="padding:8px">Contact</th><th style="padding:8px">First line</th></tr>${rows}</table>`;
}

export const emailButton = (href: string, label: string) =>
  `<a href="${esc(href)}" style="background:#c04e0b;color:#ffffff;padding:10px 16px;border-radius:8px;text-decoration:none;display:inline-block;font-weight:600">${esc(label)}</a>`;
