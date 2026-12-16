import type { APIRoute } from 'astro';
import { routes } from '../lib/data';

const pages = ['/', '/tuyen/', '/huong-dan-dat-ve/', '/thanh-toan/', '/cau-hoi-thuong-gap/', '/gioi-thieu/', '/lien-he/',
  '/chinh-sach/dieu-khoan/', '/chinh-sach/doi-huy-ve/', '/chinh-sach/bao-mat/'];

export const GET: APIRoute = ({ site }) => {
  const urls = [...pages, ...routes.map((r) => `/tuyen/${r.id}/`)];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${new URL(u, site).href}</loc></url>`).join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
