import type { APIRoute } from 'astro';
import { routes } from '../lib/data';

export const GET: APIRoute = ({ site }) => {
  const urls = ['/', '/tuyen/', ...routes.map((r) => `/tuyen/${r.id}/`)];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${new URL(u, site).href}</loc></url>`).join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
