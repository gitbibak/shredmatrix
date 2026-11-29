import { readFile } from 'node:fs/promises';

// Reviews members wrote and allowed us to publish, read at build time through
// the same public, RLS-limited endpoint the app uses. Never invented, never
// aggregated into a rating. If the request fails the pages build without them.
async function publicSupabaseConfig(rootDir) {
  const config = { url: process.env.VITE_SUPABASE_URL, key: process.env.VITE_SUPABASE_ANON_KEY };
  if (config.url && config.key) return config;
  try {
    const text = await readFile(`${rootDir}/.env`, 'utf8');
    for (const line of text.split('\n')) {
      const match = line.match(/^\s*(VITE_SUPABASE_URL|VITE_SUPABASE_ANON_KEY)\s*=\s*"?([^"\s]+)"?\s*$/);
      if (match?.[1] === 'VITE_SUPABASE_URL') config.url ||= match[2];
      if (match?.[1] === 'VITE_SUPABASE_ANON_KEY') config.key ||= match[2];
    }
  } catch { /* No local env file: build without reviews. */ }
  return config;
}

export async function loadPublishedReviews(rootDir, fetchImpl = fetch) {
  const { url, key } = await publicSupabaseConfig(rootDir);
  if (!url || !key) return [];
  try {
    const query = 'select=body,result_summary,language,display_name,created_at&status=eq.approved&consent_public=eq.true&order=created_at.desc&limit=50';
    const response = await fetchImpl(`${url}/rest/v1/testimonials?${query}`, {
      headers: { apikey: key, authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return [];
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : [])
      .filter((row) => typeof row?.body === 'string' && row.body.trim())
      .map((row) => ({
        body: row.body.trim().slice(0, 1200),
        summary: typeof row.result_summary === 'string' ? row.result_summary.trim().slice(0, 200) : '',
        language: ['tr', 'en', 'es'].includes(row.language) ? row.language : 'tr',
        name: typeof row.display_name === 'string' ? row.display_name.trim().slice(0, 40) : '',
        date: String(row.created_at || '').slice(0, 10),
      }));
  } catch {
    return [];
  }
}
