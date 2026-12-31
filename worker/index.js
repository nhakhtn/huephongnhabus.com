// Worker đứng trước trang tĩnh (dist/).
// - Trang HTML: lấy bản tĩnh rồi điền giờ chạy, giá vé, thông báo từ D1 (worker/live.js)
// - /admin/...    : trang quản trị (worker/admin.js), cần mật khẩu ADMIN_PASSWORD
// - /api/contact  : nhận form liên hệ, lưu vào D1, gửi thư báo
// - /api/booking  : nhận yêu cầu đặt vé (chờ quản trị duyệt); /api/booking/lookup: khách tra vé
// - Trang tiếng Anh (mặc định, ở gốc): khách chưa chọn ngôn ngữ thì chuyển sang ngôn ngữ của trình duyệt
// - Địa chỉ cũ (/en/..., trang tiếng Việt không có /vi/): chuyển hẳn sang địa chỉ mới
// - /api/trips    : chuyến theo ngày cho ô chọn ngày (?routes=a,b&date=YYYY-MM-DD&lang=xx&limit=8), xem worker/schedule.js
// - /llms.txt, /openapi.json, /api/v1/trips, /api/v1/bookings: cho AI đọc trang và đặt chỗ thay khách (worker/agent.js)
// - /api/health   : kiểm tra kết nối D1
// - /media/<key>  : ảnh từ kho R2
// - Cron mỗi giờ: đọc file chuyến Huế ⇄ Phong Nha (mọi nhà xe) do job trên VPS ghi từ Vexere, lưu vào D1
//   (worker/vexere.js), xem ở /admin/vexere/. Vexere chặn IP Cloudflare nên trang không gọi Vexere.
import { loadLive, rewrite, langOfPath, vehicleParts } from './live.js';
import { scheduleFor, pickDate, apiPart, mainIds } from './schedule.js';
import { hueSide } from '../src/i18n/ui.js';
import { CODES, VEHICLES } from '../src/i18n/langs.js';
import { nearSide } from '../src/shared/geo.js';
import { handleAdmin } from './admin.js';
import { mapApi, devTripsApi } from './map.js';
import { handleDevAdmin } from './dev-admin.js';
import { clientIp } from './auth.js';
import { createBooking, lookupBooking, notifyNewMessage } from './booking.js';
import { parsePath, pickLang, pageUrl, legacyUrl, DEFAULT_LANG } from '../src/i18n/langs.js';
import { runVexereUpdate } from './vexere.js';
import { tripsV1, bookingsV1, openApi, llmsTxt } from './agent.js';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

async function contact(request, env, ctx) {
  if (request.method !== 'POST') return json({ error: 'err' }, 405);
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: 'err' }, 403);
  let form;
  try { form = await request.formData(); } catch { return json({ error: 'err' }, 400); }
  if (form.get('website')) return json({ ok: true }); // ô bẫy máy gửi rác
  const s = (k, n) => String(form.get(k) ?? '').trim().slice(0, n);
  const name = s('name', 100), phone = s('phone', 25), email = s('email', 120), message = s('message', 2000), lang = s('lang', 5) || 'vi';
  if (!name || !message) return json({ error: 'missing' }, 400);
  if (!/^[+\d(][\d\s().-]{6,24}$/.test(phone) || phone.replace(/\D/g, '').length < 8) return json({ error: 'badPhone' }, 400);
  const ip = clientIp(request);
  const recent = await env.DB.prepare(`SELECT COUNT(*) AS n FROM contact_messages WHERE ip = ? AND created_at > datetime('now', '-1 hour')`).bind(ip).first();
  if ((recent?.n || 0) >= 5) return json({ error: 'tooMany' }, 429);
  await env.DB.prepare('INSERT INTO contact_messages (name, phone, email, message, ip) VALUES (?, ?, ?, ?, ?)').bind(name, phone, email || null, message, ip).run();
  ctx?.waitUntil(notifyNewMessage(env, { name, phone, email, message, lang }).catch((e) => console.error('Thư báo lời nhắn lỗi', e)));
  return json({ ok: true });
}

const BOT = /bot|crawl|spider|slurp|google|bing|yandex|baidu|duckduck|facebookexternalhit|preview/i;

// Khách mở trang tiếng Anh (mặc định) mà trình duyệt dùng ngôn ngữ khác, và chưa từng tự chọn ngôn ngữ: chuyển sang bản dịch
function langRedirect(request, url) {
  if (request.method !== 'GET') return null;
  const info = parsePath(url.pathname);
  if (!info || info.lang !== DEFAULT_LANG) return null;
  if (/(?:^|;\s*)lang=/.test(request.headers.get('cookie') || '')) return null;
  // Máy tìm kiếm (Google, Bing...) đọc đúng trang tiếng Việt, không chuyển, để trang nào cũng được lập chỉ mục
  if (BOT.test(request.headers.get('user-agent') || '')) return null;
  const want = pickLang(request.headers.get('accept-language'));
  if (!want || want === DEFAULT_LANG) return null;
  return new Response(null, {
    status: 302,
    headers: { location: pageUrl(info.key, want, info.routeId) + url.search, vary: 'Accept-Language, Cookie', 'cache-control': 'private, no-cache' },
  });
}

// Địa chỉ của trang cũ (trước khi làm lại) mà Google từng đưa lên kết quả: chuyển hẳn sang trang mới gần nhất.
// Thêm dòng khi Search Console báo thêm địa chỉ cũ. (Các bài /guides/... nay là trang thật, không chuyển nữa.)
const OLD_SITE = {};
function oldSiteUrl(path) {
  return OLD_SITE[path.replace(/\/+$/, '').toLowerCase()] || null;
}

// Địa chỉ tạm *.workers.dev là bản trùng của huephongnhabus.com: báo máy tìm kiếm đừng đưa vào kết quả
export default {
  async fetch(request, env, ctx) {
    const res = await handle(request, env, ctx);
    if (!new URL(request.url).hostname.endsWith('.workers.dev')) return res;
    const out = new Response(res.body, res);
    out.headers.set('x-robots-tag', 'noindex');
    return out;
  },

  // Cron Trigger (wrangler.jsonc): đọc file chuyến Vexere từ VPS
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runVexereUpdate(env, 'cron'));
  },
};

async function handle(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === '/admin' || path.startsWith('/admin/')) return handleAdmin(request, env);
  if (path === '/dangphattrien/admin' || path.startsWith('/dangphattrien/admin/')) return handleDevAdmin(request, env);
  if (path === '/api/contact') return contact(request, env, ctx);
  if (path === '/api/booking') return createBooking(request, env, ctx);
  if (path === '/api/booking/lookup') return lookupBooking(request, env);
  // Cho AI: tóm tắt trang, mô tả API, chuyến theo ngày, yêu cầu đặt chỗ (worker/agent.js)
  if (path === '/llms.txt') return llmsTxt(env).catch((e) => { console.error('llms.txt lỗi', e); return new Response('Temporarily unavailable', { status: 503 }); });
  if (path === '/openapi.json') return openApi();
  if (path === '/api/v1/trips') return tripsV1(request, url, env).catch((e) => { console.error('API chuyến lỗi', e); return Response.json({ ok: false, error: 'server_error' }, { status: 500 }); });
  if (path === '/api/v1/bookings') return bookingsV1(request, env, ctx);

  const moved = (request.method === 'GET' || request.method === 'HEAD') && (oldSiteUrl(path) || legacyUrl(path));
  if (moved) return new Response(null, { status: 301, headers: { location: moved + url.search } });

  const redirect = langRedirect(request, url);
  if (redirect) return redirect;

  if (path === '/api/trips') return tripsApi(url, env);
  if (path === '/api/dev/trips') return devTripsApi(url, env).catch((e) => { console.error('API chuyến (đang phát triển) lỗi', e); return Response.json({ ok: false, error: 'err' }, { status: 500 }); });
  // Trang đang phát triển: gõ thiếu chữ t vẫn tới đúng trang
  if (path === '/dangphatrien' || path.startsWith('/dangphatrien/')) return Response.redirect(new URL(path.replace('/dangphatrien', '/dangphattrien') + (path === '/dangphatrien' ? '/' : '') + url.search, url), 301);
  if (path === '/api/map') return mapApi(url, env).catch((e) => { console.error('API bản đồ lỗi', e); return Response.json({ ok: false, error: 'err' }, { status: 500 }); });

  if (path === '/api/health') {
    try {
      const row = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM routes) AS routes, (SELECT COUNT(*) FROM trips WHERE active = 1) AS trips').first();
      return json({ ok: true, ...row });
    } catch {
      return json({ ok: false, error: 'Không đọc được D1' }, 500);
    }
  }

  if (path.startsWith('/media/')) {
    const key = decodeURIComponent(path.slice('/media/'.length));
    if (!key || key.includes('..')) return new Response('Không tìm thấy', { status: 404 });
    const obj = await env.MEDIA.get(key);
    if (!obj) return new Response('Không tìm thấy ảnh', { status: 404 });
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set('etag', obj.httpEtag);
    headers.set('cache-control', 'public, max-age=86400');
    return new Response(obj.body, { headers });
  }

  // Trang đang phát triển (/dangphattrien/): không cho Google, Bing lưu; không điền số liệu vào trang (trang tự gọi API)
  if (path === '/dangphattrien' || path.startsWith('/dangphattrien/')) {
    const r = await env.ASSETS.fetch(request);
    const h = new Headers(r.headers);
    h.set('x-robots-tag', 'noindex, nofollow');
    h.set('cache-control', 'no-cache');
    return new Response(r.body, { status: r.status, headers: h });
  }

  const res = await env.ASSETS.fetch(request);
  const type = res.headers.get('content-type') || '';
  if (request.method !== 'GET' || !type.includes('text/html') || (res.status !== 200 && res.status !== 404)) return res;
  try {
    const live = await loadLive(env.DB);
    // Chuyến theo ngày: trang chủ và trang chiều xe nhận ?date=, trang khác dùng hôm nay (giờ Việt Nam)
    const { lang, key, routeId } = langOfPath(path);
    const date = pickDate(url.searchParams.get('date'));
    // Chỉ đọc chuyến các tuyến trang cần: trang tuyến chỉ tuyến đó, trang Các chiều xe mọi tuyến, trang khác tuyến chính
    const need = key === 'route' ? [routeId] : key === 'routes' ? null : mainIds(live);
    const sched = await scheduleFor(env.DB, live, date, lang, need);
    const out = rewrite(new Response(res.body, res), live, path, { near: nearSide(request.cf?.latitude, request.cf?.longitude), sched, date });
    const headers = new Headers(out.headers);
    headers.delete('etag');
    headers.set('cache-control', 'no-cache');
    if (parsePath(path)?.lang === DEFAULT_LANG) headers.set('vary', 'Accept-Language, Cookie');
    return new Response(out.body, { status: res.status, headers });
  } catch (e) {
    console.error('Không đọc được D1, trả bản tĩnh', e);
    return env.ASSETS.fetch(request);
  }
}

// GET /api/trips: chuyến của ngày khách chọn, trả HTML thẻ chuyến dựng sẵn và số liệu cho từng chiều
async function tripsApi(url, env) {
  const lang = CODES.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en';
  const date = pickDate(url.searchParams.get('date'));
  const limit = Math.max(0, Math.min(50, Number.parseInt(url.searchParams.get('limit') || '0', 10) || 0));
  try {
    const live = await loadLive(env.DB);
    const kindAsked = VEHICLES[url.searchParams.get('kind')] ? url.searchParams.get('kind') : '';
    // Trang theo loại xe chỉ có tuyến chính Huế ⇄ Phong Nha
    const allowed = kindAsked ? mainIds(live) : [...live.routes.keys()];
    const asked = (url.searchParams.get('routes') || '').split(',').filter((id) => allowed.includes(id));
    const ids = asked.length ? asked : allowed;
    const sched = await scheduleFor(env.DB, live, date, lang, kindAsked ? mainIds(live) : ids);
    const kind = kindAsked;
    // ?kind=sleeper|limousine (trang theo loại xe): chỉ chuyến loại xe đó, kèm số liệu, bảng nhà xe, điểm đón trả, câu hỏi nhanh
    const v = kind ? vehicleParts(live, sched, kind, lang, date) : null;
    const routes = Object.fromEntries(ids.map((id) => {
      const r = live.routes.get(id);
      return [id, apiPart(v ? v.per[id] : sched.get(id), lang, hueSide(r.from_city, r.to_city), limit)];
    }));
    const vehicle = v ? { facts: v.facts, opsHtml: v.opsHtml, stopsHtml: v.stopsHtml, quickHtml: v.quickHtml } : undefined;
    return Response.json({ ok: true, date, estimated: Object.values(routes).some((r) => r.estimated), routes, ...(vehicle ? { vehicle } : {}) },
      { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  } catch (e) {
    console.error('Không đọc được chuyến theo ngày', e);
    return json({ ok: false, error: 'err' }, 500);
  }
}
