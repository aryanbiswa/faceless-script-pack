import { NextResponse, type NextRequest } from 'next/server';
import { getViewer } from '@/lib/auth';
import { createClient } from '@/lib/supabase';
import { tidyOpener } from '@/lib/format';

const csvCell = (v: unknown) => {
  let s = Array.isArray(v) ? v.join('; ') : String(v ?? '');
  // Store names and pages come from the open web: never let a cell start like a spreadsheet formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const supabase = await createClient(); // RLS: clients only ever see their own rows
  const q = request.nextUrl.searchParams.get('q');
  const onlyNew = request.nextUrl.searchParams.get('new');

  // Export only the viewer's own subscription (admins can read every row through RLS, so filter explicitly).
  const { data: client } = await supabase.from('clients').select('id').eq('profile_id', viewer.id).maybeSingle();
  if (!client) return NextResponse.json({ error: 'No lead subscription is linked to this login.' }, { status: 404 });

  let query = supabase.from('leads').select('*').eq('client_id', client.id).order('created_at', { ascending: false }).limit(10000);
  if (q) query = query.or(`company.ilike.%${q.replace(/[%,()]/g, '')}%,website.ilike.%${q.replace(/[%,()]/g, '')}%`);
  if (onlyNew) query = query.gte('created_at', new Date(Date.now() - 7 * 86_400_000).toISOString());
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const header = ['brand', 'website', 'email', 'all_emails', 'instagram', 'tiktok', 'meta_ads', 'video_ads', 'first_ad_seen', 'ad_library_url', 'store_age_days', 'products', 'price_min', 'price_max', 'apps_detected', 'missing_apps', 'opener', 'niche', 'added'];
  const lines = (data ?? []).map((l: any) => {
    const r = l.raw ?? {};
    return [l.company, l.website, l.email, r.emails, r.instagram, r.tiktok, r.adsCount, r.videoAdsCount, r.firstAdSeen, r.adLibraryUrl, r.storeAgeDays, r.productsCount, r.priceMin, r.priceMax, r.appsDetected, r.missingApps, tidyOpener(l.personalized_opener), l.keyword, l.created_at?.slice(0, 10)].map(csvCell).join(',');
  });
  return new NextResponse([header.join(','), ...lines].join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
