/** Minimal Resend sender (REST). Returns false instead of throwing when email isn't configured. */
export async function sendEmail(to: string, subject: string, html: string): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: 'RESEND_API_KEY not set' };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM ?? 'Leads <onboarding@resend.dev>', to: [to], subject, html }),
  });
  if (!res.ok) return { ok: false, error: `Resend ${res.status}: ${(await res.text()).slice(0, 200)}` };
  return { ok: true };
}

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function leadsTableHtml(leads: any[]): string {
  const rows = leads
    .map(
      (l) => `<tr>
  <td style="padding:8px;border-bottom:1px solid #eee"><b>${esc(l.company)}</b><br><a href="${esc(l.website)}">${esc(l.website)}</a></td>
  <td style="padding:8px;border-bottom:1px solid #eee">${esc(l.raw?.adsCount ?? '')} ads<br><small>since ${esc(l.signal_date ?? '')}</small></td>
  <td style="padding:8px;border-bottom:1px solid #eee">${esc(l.email ?? '')}</td>
  <td style="padding:8px;border-bottom:1px solid #eee;font-size:13px;color:#444">${esc(l.personalized_opener ?? '')}</td>
</tr>`,
    )
    .join('');
  return `<table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:14px">
<tr style="text-align:left;background:#f6f6f6"><th style="padding:8px">Brand</th><th style="padding:8px">Ads</th><th style="padding:8px">Email</th><th style="padding:8px">Opener</th></tr>${rows}</table>`;
}
