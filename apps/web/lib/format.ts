/** "Oct 12, 2026" from an ISO date or timestamp (UTC, so server and browser agree). */
export function formatDay(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
}

/** "h•••@brand.com" for public previews. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!domain) return '•••';
  return `${user.slice(0, 1)}•••@${domain}`;
}

/** Older scanner openers ended the ad sentence with "(2 video)", which reads badly in an email. */
export const tidyOpener = (s: string | null | undefined) => String(s ?? '').replace(/\s*\(\d+ video\)/g, '');

export const money =(n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`;

export const SIGNAL_LABEL: Record<string, string> = {
  new_advertiser: 'New advertiser',
  launched_new_ads: 'New ads in last 14 days',
  running_ads: 'Running ads',
  store_checked: 'Store checked',
};

export const SIGNAL_CLASS: Record<string, string> = {
  new_advertiser: 'accent',
  launched_new_ads: 'info',
  running_ads: 'ok',
  store_checked: 'idle',
};
