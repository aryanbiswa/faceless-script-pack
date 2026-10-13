const API = 'https://api.apify.com/v2';

function token() {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new Error('APIFY_TOKEN is not set');
  return t;
}

/** "user/actor" and "user~actor" both work; the REST path needs "~". */
const actorPath = (actorId: string) => encodeURIComponent(actorId.replace('/', '~'));

/** Start an actor run with an ad-hoc webhook that calls us back when it finishes. */
export async function startActorRun(actorId: string, input: unknown, webhookUrl: string, opts: { maxTotalChargeUsd?: number } = {}) {
  // Apify can't call localhost, so local runs skip the webhook (use "Re-import" in the admin instead).
  const isLocal = /\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(webhookUrl);
  const webhooks = Buffer.from(
    JSON.stringify([{ eventTypes: ['ACTOR.RUN.SUCCEEDED', 'ACTOR.RUN.FAILED', 'ACTOR.RUN.TIMED_OUT', 'ACTOR.RUN.ABORTED'], requestUrl: webhookUrl }]),
  ).toString('base64');
  const params = new URLSearchParams();
  if (!isLocal) params.set('webhooks', webhooks);
  // Hard spending cap for pay-per-event Store actors.
  if (opts.maxTotalChargeUsd) params.set('maxTotalChargeUsd', String(opts.maxTotalChargeUsd));
  const qs = params.toString();
  const res = await fetch(`${API}/acts/${actorPath(actorId)}/runs${qs ? `?${qs}` : ''}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`Apify start failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const { data } = await res.json();
  return data as { id: string; status: string; defaultDatasetId: string; startedAt: string };
}

export async function getRun(runId: string) {
  const res = await fetch(`${API}/actor-runs/${runId}`, { headers: { Authorization: `Bearer ${token()}` } });
  if (!res.ok) throw new Error(`Apify run lookup failed (${res.status})`);
  return (await res.json()).data as { id: string; status: string; defaultDatasetId: string; finishedAt: string | null; usageTotalUsd?: number };
}

/** Total Apify spend for the current billing month (includes paid Store actors our actor calls). Null if unavailable. */
export async function getMonthlyUsageUsd(): Promise<number | null> {
  try {
    const res = await fetch(`${API}/users/me/usage/monthly`, { headers: { Authorization: `Bearer ${token()}` }, cache: 'no-store' });
    if (!res.ok) return null;
    const d = (await res.json()).data ?? {};
    const v = d.totalUsageCreditsUsdAfterVolumeDiscount ?? d.totalUsageCreditsUsdBeforeVolumeDiscount ?? d.totalUsageCreditsUsd;
    return typeof v === 'number' ? v : null;
  } catch {
    return null;
  }
}

export async function getDatasetItems(datasetId: string, limit = 5000): Promise<any[]> {
  const res = await fetch(`${API}/datasets/${datasetId}/items?clean=true&format=json&limit=${limit}`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  if (!res.ok) throw new Error(`Apify dataset fetch failed (${res.status})`);
  return res.json();
}
