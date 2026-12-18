import type { APIRoute } from 'astro';
import { routes } from '../lib/data';
import { LANGS, PAGES, GUIDES, VEHICLES, pageUrl } from '../i18n/langs.js';

// Mỗi trang kèm các bản ngôn ngữ khác (hreflang) để công cụ tìm kiếm hiểu đó là bản dịch của nhau
export const GET: APIRoute = ({ site }) => {
  const abs = (u: string) => new URL(u, site).href;
  const items: [string, string][] = [...Object.keys(PAGES).map((k) => [k, ''] as [string, string]), ...routes.map((r) => ['route', r.id] as [string, string]), ...Object.keys(VEHICLES).map((k) => ['vehicle', k] as [string, string]), ...GUIDES.map((id) => ['post', id] as [string, string])];
  const urls: string[] = [];
  for (const [key, id] of items) {
    const alts = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l.html || l.code}" href="${abs(pageUrl(key, l.code, id))}"/>`).join('\n')
      + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(pageUrl(key, 'en', id))}"/>`;
    for (const l of LANGS) urls.push(`  <url><loc>${abs(pageUrl(key, l.code, id))}</loc>\n${alts}\n  </url>`);
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
