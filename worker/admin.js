// Trang quản trị: /admin/
// Nhập, sửa, bật/tắt chuyến xe, nhà xe, loại xe; sửa dòng thông báo đầu trang; đọc tin nhắn từ form liên hệ.
// Đơn đặt vé, thông tin liên hệ, Gmail và câu hỏi thường gặp nằm ở worker/admin-extra.js.
// Trang khách đọc thẳng từ D1 nên sửa xong là trang khách đổi ngay.
import { esc, formatPrice, formatDuration } from '../src/shared/render.js';
import site from '../src/data/site.json';
import { toUsd } from '../src/i18n/ui.js';
import { usdRate } from './booking.js';
import { LANGS } from '../src/i18n/langs.js';
import * as X from './admin-extra.js';
import { vexereAdmin, vexereRunNow, vexereProbe } from './vexere.js';
import { mapSettingsPage, saveMapSettings, stopsPage, stopEditPage, saveStop, deleteStop, resolveMapsLink } from './map.js';
import { isLoggedIn, sessionCookie, clearCookie, clientIp, tooManyFails, checkPassword, recordFail, clearFails, sameOrigin } from './auth.js';

const MESSAGES = {
  saved: 'Đã lưu.', bad_rate: 'Chưa lưu: tỷ giá phải là số nguyên từ 1.000 đến 1.000.000.', deleted: 'Đã xóa.', toggled: 'Đã đổi trạng thái.', copied: 'Đã nhân bản chuyến. Sửa giờ chạy rồi lưu.',
  in_use: 'Không xóa được vì đang được dùng. Bạn có thể tắt thay vì xóa.', has_bookings: 'Chuyến đã có đơn đặt chỗ nên không xóa được. Bạn có thể tắt chuyến.',
  logged_out: 'Đã đăng xuất.',
};

export const html = (body, init = {}) => new Response(body, { ...init, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', ...(init.headers || {}) } });
export const redirect = (to, headers = {}) => new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store', ...headers } });

const CSS = `
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f5f7f6;color:#1f2937;line-height:1.5}
a{color:#0f766e}header{background:#0b4f4a;color:#fff}header .w{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;min-height:56px}
header a{color:#fff;text-decoration:none;font-weight:600;padding:6px 8px;border-radius:6px}header a.on,header a:hover{background:rgba(255,255,255,.15)}
header .brand{font-weight:800;margin-right:auto}.w{max-width:1100px;margin:0 auto;padding:0 16px}main{padding:24px 0 60px}
h1{font-size:1.5rem;margin:0 0 16px}h2{font-size:1.15rem;margin:28px 0 10px}
.card{background:#fff;border:1px solid #e3e8e7;border-radius:12px;padding:18px;margin-bottom:16px}
.stats{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))}.stat b{display:block;font-size:1.6rem;color:#0b4f4a}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e3e8e7;border-radius:12px;overflow:hidden}
th,td{padding:10px;border-bottom:1px solid #eef2f1;text-align:left;vertical-align:middle;font-size:.93rem}th{background:#f0f5f4;font-size:.8rem;text-transform:uppercase;color:#4b5563}
tr.off td{color:#9ca3af}.scroll{overflow-x:auto}
.btn{display:inline-flex;align-items:center;gap:4px;font:inherit;font-size:.88rem;font-weight:600;border:1px solid #d6dedc;background:#fff;color:#0b2422;padding:6px 12px;border-radius:8px;cursor:pointer;text-decoration:none;white-space:nowrap}
.btn-p{background:#0f766e;border-color:#0f766e;color:#fff}.btn-d{color:#b91c1c;border-color:#f3c4c4}
.row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}form.inline{display:inline}
.f{display:grid;gap:14px;max-width:720px}.f .two{display:grid;gap:14px;grid-template-columns:1fr 1fr}
label{display:grid;gap:4px;font-weight:600;font-size:.9rem}label.chk{display:flex;gap:8px;align-items:center;font-weight:500}
input,select,textarea{font:inherit;padding:9px 11px;border:1px solid #d6dedc;border-radius:8px;background:#fff;width:100%}input[type=checkbox]{width:auto}
textarea{min-height:80px}.hint{font-weight:400;color:#6b7280;font-size:.82rem}
.flash{background:#e6f4f2;border-left:4px solid #0f766e;padding:10px 14px;border-radius:8px;margin-bottom:16px}
.err{background:#fef2f2;border-left-color:#b91c1c}.tabs{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap}
.tabs a{padding:7px 14px;border-radius:999px;border:1px solid #d6dedc;text-decoration:none;font-weight:600;background:#fff}.tabs a.on{background:#0f766e;color:#fff;border-color:#0f766e}
.badge{font-size:.75rem;padding:2px 8px;border-radius:999px;background:#e6f4f2;color:#0f766e;font-weight:700}.badge.off{background:#f3f4f6;color:#6b7280}
.login{max-width:380px;margin:10vh auto}.muted{color:#6b7280}
@media(max-width:640px){.f .two{grid-template-columns:1fr}}`;

export function layout(title, body, { active = '', flash = '', error = '' } = {}) {
  const nav = [['/admin/', 'Tổng quan', 'home'], ['/admin/dat-ve/', 'Đặt vé', 'book'], ['/admin/chuyen/', 'Chuyến xe', 'trips'], ['/admin/nha-xe/', 'Nhà xe', 'ops'], ['/admin/loai-xe/', 'Loại xe', 'types'],
    ['/admin/cau-hoi/', 'Câu hỏi', 'faq'], ['/admin/tin-nhan/', 'Tin nhắn', 'msgs'], ['/admin/thong-tin/', 'Liên hệ', 'info'], ['/admin/email/', 'Gmail', 'mail'], ['/admin/vexere/', 'Vexere', 'vexere'], ['/admin/ban-do/', 'Bản đồ', 'map'], ['/admin/diem-don/', 'Điểm đón trả', 'stops']];
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · Quản trị</title><link rel="icon" href="/favicon.svg"><style>${CSS}</style></head><body>
<header><div class="w"><a class="brand" href="/admin/">Quản trị Huế Phong Nha Bus</a>
${nav.map(([h, l, k]) => `<a href="${h}"${active === k ? ' class="on"' : ''}>${l}</a>`).join('')}
<a href="/" target="_blank" rel="noopener">Xem trang ↗</a>
<form class="inline" method="post" action="/admin/dang-xuat"><button class="btn" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.4)">Đăng xuất</button></form></div></header>
<main><div class="w">${flash ? `<div class="flash">${esc(flash)}</div>` : ''}${error ? `<div class="flash err">${esc(error)}</div>` : ''}${body}</div></main></body></html>`;
}

export const flashOf = (url) => MESSAGES[url.searchParams.get('msg')] || '';

function loginPage(error = '', noPassword = false) {
  const body = noPassword
    ? `<div class="card"><h1>Chưa bật trang quản trị</h1><p>Cần đặt mật khẩu quản trị trước. Thêm secret <b>ADMIN_PASSWORD</b> trong GitHub (Settings › Secrets and variables › Actions) rồi chạy lại Action deploy, hoặc đặt trong Cloudflare (Workers › huephongnhabus › Settings › Variables and Secrets).</p></div>`
    : `<div class="card"><h1>Đăng nhập quản trị</h1>${error ? `<div class="flash err">${esc(error)}</div>` : ''}
<form class="f" method="post" action="/admin/dang-nhap"><label>Mật khẩu<input type="password" name="password" required autofocus autocomplete="current-password"></label>
<button class="btn btn-p" type="submit">Đăng nhập</button></form></div>`;
  return html(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Đăng nhập · Quản trị</title><style>${CSS}</style></head><body><div class="login w">${body}</div></body></html>`, { status: error ? 401 : 200 });
}

// ---- tiện ích ----
const slugify = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'muc';
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const opt = (list, value, label = (x) => x.name) => list.map((x) => `<option value="${esc(x.id)}"${x.id === value ? ' selected' : ''}>${esc(label(x))}</option>`).join('');

async function uniqueId(db, table, base) {
  let id = base, n = 2;
  while (await db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).bind(id).first()) id = `${base}-${n++}`;
  return id;
}

export const toggleBtn = (action, on) => `<form class="inline" method="post" action="${action}"><button class="btn">${on ? 'Tắt' : 'Bật'}</button></form>`;
export const deleteBtn = (action, what) => `<form class="inline" method="post" action="${action}" onsubmit="return confirm('Xóa ${esc(what)}?')"><button class="btn btn-d">Xóa</button></form>`;

// ---- Tổng quan ----
async function dashboard(env, url) {
  const db = env.DB;
  const rate = await usdRate(env);
  const [routes, counts, notice, noticeEn] = await db.batch([
    db.prepare(`SELECT r.id, f.name AS f, d.name AS t, (SELECT COUNT(*) FROM trips WHERE route_id = r.id AND active = 1) AS on_n,
                (SELECT COUNT(*) FROM trips WHERE route_id = r.id AND id NOT LIKE 'vexere-%') AS all_n, (SELECT MIN(price) FROM trips WHERE route_id = r.id AND active = 1) AS min_p
                FROM routes r JOIN cities f ON f.id = r.from_city JOIN cities d ON d.id = r.to_city ORDER BY CASE WHEN r.id IN ('hue-phong-nha', 'phong-nha-hue') THEN 0 ELSE 1 END, r.id DESC`),
    db.prepare(`SELECT (SELECT COUNT(*) FROM operators WHERE active = 1) AS ops, (SELECT COUNT(*) FROM contact_messages WHERE is_read = 0) AS unread,
                (SELECT COUNT(*) FROM bookings WHERE status = 'moi') AS pending`),
    db.prepare(`SELECT value FROM settings WHERE key = 'notice'`),
    db.prepare(`SELECT value FROM settings WHERE key = 'notice_en'`),
  ]);
  const c = counts.results[0];
  const body = `<h1>Tổng quan</h1>
<div class="stats">
<a class="card stat" style="text-decoration:none;color:inherit${c.pending ? ';border-color:#f59e0b' : ''}" href="/admin/dat-ve/"><span class="muted">Đơn đặt vé chờ duyệt</span><b>${c.pending}</b></a>
${routes.results.filter((r) => site.featuredRoutes.includes(r.id) || r.on_n).map((r) => `<a class="card stat" style="text-decoration:none;color:inherit" href="/admin/chuyen/?route=${esc(r.id)}"><span class="muted">${esc(r.f)} → ${esc(r.t)}</span><b>${r.on_n} chuyến</b><span class="muted">${r.all_n - r.on_n} đang tắt · giá từ ${r.min_p ? esc(formatPrice(toUsd(r.min_p, rate), 'en')) : '–'}</span></a>`).join('')}
<a class="card stat" style="text-decoration:none;color:inherit" href="/admin/nha-xe/"><span class="muted">Nhà xe đang bật</span><b>${c.ops}</b></a>
<a class="card stat" style="text-decoration:none;color:inherit" href="/admin/tin-nhan/"><span class="muted">Tin nhắn chưa đọc</span><b>${c.unread}</b></a>
</div>
<h2>Dòng thông báo đầu trang</h2>
<div class="card"><form class="f" method="post" action="/admin/cai-dat">
<label>Tiếng Việt <span class="hint">Để trống thì trang khách không hiện dòng thông báo.</span><textarea name="notice" maxlength="300">${esc(notice.results[0]?.value || '')}</textarea></label>
<label>Tiếng Anh <span class="hint">Hiện cho khách ở mọi ngôn ngữ khác tiếng Việt. Để trống thì không hiện.</span><textarea name="notice_en" maxlength="300" lang="en">${esc(noticeEn.results[0]?.value || '')}</textarea></label>
<div><button class="btn btn-p">Lưu thông báo</button></div></form></div>
<h2>Tỷ giá đô la Mỹ</h2>
<div class="card"><form class="f" method="post" action="/admin/cai-dat">
<label>Số đồng cho 1 đô la Mỹ <span class="hint">Nhà xe trên Vexere báo giá bằng tiền đồng; trang (cả trang quản trị) hiện đô la Mỹ = giá nhà xe ÷ tỷ giá, luôn làm tròn lên đô chẵn. Đổi xong, giá đổi ngay.</span><input type="number" name="usd_rate" required min="1000" max="1000000" step="1" value="${rate}"></label>
<div><button class="btn btn-p">Lưu tỷ giá</button></div></form></div>`;
  return html(layout('Tổng quan', body, { active: 'home', flash: flashOf(url) }));
}

async function saveSettings(env, form) {
  const q = `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`;
  if (form.has('usd_rate')) {
    const rate = Number(form.get('usd_rate'));
    if (!Number.isInteger(rate) || rate < 1000 || rate > 1000000) return redirect('/admin/?msg=bad_rate');
    await env.DB.prepare(q).bind('usd_rate', String(rate)).run();
    return redirect('/admin/?msg=saved');
  }
  await env.DB.batch([env.DB.prepare(q).bind('notice', str(form.get('notice'), 300)), env.DB.prepare(q).bind('notice_en', str(form.get('notice_en'), 300))]);
  return redirect('/admin/?msg=saved');
}

// ---- Chuyến xe ----
async function tripsList(env, url) {
  const db = env.DB;
  const routes = (await db.prepare(`SELECT r.id, f.name AS f, d.name AS t FROM routes r JOIN cities f ON f.id = r.from_city JOIN cities d ON d.id = r.to_city ORDER BY CASE WHEN r.id IN ('hue-phong-nha', 'phong-nha-hue') THEN 0 ELSE 1 END, r.id DESC`).all()).results;
  const routeId = routes.some((r) => r.id === url.searchParams.get('route')) ? url.searchParams.get('route') : routes[0]?.id;
  const rate = await usdRate(env);
  const trips = (await db.prepare(`SELECT t.*, o.name AS op_name, o.active AS op_active, b.name AS bt_name FROM trips t
      JOIN operators o ON o.id = t.operator_id JOIN bus_types b ON b.id = t.bus_type WHERE t.route_id = ? AND t.id NOT LIKE 'vexere-%' ORDER BY t.departure`).bind(routeId).all()).results;
  const rows = trips.map((t) => `<tr class="${t.active && t.op_active ? '' : 'off'}">
<td><b>${esc(t.departure)}</b> → ${esc(t.arrival)}${t.arrives_next_day ? ' <span class="hint">+1 ngày</span>' : ''}<div class="hint">${esc(formatDuration(t.duration_minutes))}</div></td>
<td>${esc(t.op_name)}${t.op_active ? '' : ' <span class="badge off">nhà xe tắt</span>'}<div class="hint">${esc(t.bt_name)}</div></td>
<td><b>${esc(formatPrice(toUsd(t.price, rate), 'en'))}</b></td>
<td class="hint">${esc(t.pickup || '')}<br>${esc(t.dropoff || '')}</td>
<td>${t.active ? '<span class="badge">Đang bán</span>' : '<span class="badge off">Đang tắt</span>'}</td>
<td><div class="row"><a class="btn" href="/admin/chuyen/${encodeURIComponent(t.id)}">Sửa</a>
${toggleBtn(`/admin/chuyen/${encodeURIComponent(t.id)}/bat-tat`, t.active)}
<form class="inline" method="post" action="/admin/chuyen/${encodeURIComponent(t.id)}/nhan-ban"><button class="btn">Nhân bản</button></form>
${deleteBtn(`/admin/chuyen/${encodeURIComponent(t.id)}/xoa`, `chuyến ${t.departure}`)}</div></td></tr>`).join('');
  const body = `<h1>Chuyến xe</h1>
<div class="tabs">${routes.map((r) => `<a href="/admin/chuyen/?route=${esc(r.id)}"${r.id === routeId ? ' class="on"' : ''}>${esc(r.f)} → ${esc(r.t)}</a>`).join('')}</div>
<p><a class="btn btn-p" href="/admin/chuyen/moi?route=${esc(routeId)}">+ Thêm chuyến</a> <span class="hint">Chuyến tắt sẽ không hiện trên trang khách.</span></p>
<div class="scroll"><table><thead><tr><th>Giờ chạy</th><th>Nhà xe · Loại xe</th><th>Giá</th><th>Đón / Trả</th><th>Trạng thái</th><th></th></tr></thead>
<tbody>${rows || '<tr><td colspan="6" class="muted">Chưa có chuyến nào.</td></tr>'}</tbody></table></div>`;
  return html(layout('Chuyến xe', body, { active: 'trips', flash: flashOf(url) }));
}

async function tripForm(env, url, id, values = null, error = '') {
  const db = env.DB;
  const rate = await usdRate(env);
  const [routes, ops, types] = await db.batch([
    db.prepare(`SELECT r.id, f.name || ' → ' || d.name AS name FROM routes r JOIN cities f ON f.id = r.from_city JOIN cities d ON d.id = r.to_city ORDER BY CASE WHEN r.id IN ('hue-phong-nha', 'phong-nha-hue') THEN 0 ELSE 1 END, r.id DESC`),
    db.prepare("SELECT id, name, active FROM operators WHERE id != 'vexere' ORDER BY name"),
    db.prepare('SELECT id, name FROM bus_types ORDER BY name'),
  ]);
  let t = values;
  if (!t && id) {
    t = await db.prepare('SELECT * FROM trips WHERE id = ?').bind(id).first();
    if (!t) return html(layout('Không thấy chuyến', '<h1>Không thấy chuyến này</h1><p><a href="/admin/chuyen/">Về danh sách chuyến</a></p>'), { status: 404 });
  }
  if (!t) {
    const r = await db.prepare('SELECT * FROM routes WHERE id = ?').bind(url.searchParams.get('route') || '').first();
    const last = r && await db.prepare('SELECT pickup, dropoff FROM trips WHERE route_id = ? ORDER BY rowid DESC LIMIT 1').bind(r.id).first();
    t = { route_id: r?.id, active: 1, pickup: last?.pickup || '', dropoff: last?.dropoff || '' };
  }
  if (!ops.results.length || !types.results.length) {
    return html(layout('Thêm chuyến', `<h1>Cần có nhà xe và loại xe trước</h1><p><a href="/admin/nha-xe/moi">Thêm nhà xe</a> · <a href="/admin/loai-xe/moi">Thêm loại xe</a></p>`, { active: 'trips' }));
  }
  const body = `<h1>${id ? 'Sửa chuyến' : 'Thêm chuyến'}</h1>
<div class="card"><form class="f" method="post" action="/admin/chuyen/luu">
<input type="hidden" name="id" value="${esc(id || '')}">
<label>Chiều xe<select name="route_id">${opt(routes.results, t.route_id)}</select></label>
<div class="two"><label>Nhà xe<select name="operator_id">${opt(ops.results, t.operator_id, (o) => o.name + (o.active ? '' : ' (đang tắt)'))}</select></label>
<label>Loại xe<select name="bus_type">${opt(types.results, t.bus_type)}</select></label></div>
<div class="two"><label>Giờ đi<input type="time" name="departure" required value="${esc(t.departure || '')}"></label>
<label>Giờ đến dự kiến<input type="time" name="arrival" required value="${esc(t.arrival || '')}"></label></div>
<label class="chk"><input type="checkbox" name="arrives_next_day" value="1"${t.arrives_next_day ? ' checked' : ''}> Đến vào ngày hôm sau <span class="hint">(tự bật nếu giờ đến sớm hơn giờ đi)</span></label>
<div class="two"><label>Giá vé (USD) <span class="hint">đô chẵn mỗi khách</span><input type="number" name="price_usd" required min="0" step="1" inputmode="numeric" value="${esc(t.price == null ? '' : toUsd(t.price, rate))}"></label>
<label>Số ghế <span class="hint">không bắt buộc</span><input type="number" name="seats_total" min="0" value="${esc(t.seats_total ?? '')}"></label></div>
<label>Điểm đón<input name="pickup" maxlength="200" value="${esc(t.pickup || '')}"></label>
<label>Điểm trả<input name="dropoff" maxlength="200" value="${esc(t.dropoff || '')}"></label>
<label class="chk"><input type="checkbox" name="active" value="1"${t.active ? ' checked' : ''}> Đang bán (hiện trên trang khách)</label>
<div class="row"><button class="btn btn-p">Lưu chuyến</button><a class="btn" href="/admin/chuyen/?route=${esc(t.route_id || '')}">Hủy</a></div>
</form></div>`;
  return html(layout(id ? 'Sửa chuyến' : 'Thêm chuyến', body, { active: 'trips', error }), { status: error ? 400 : 200 });
}

// Giá nhập bằng đô chẵn, lưu bằng tiền đồng theo tỷ giá hiện tại (cùng đơn vị với giá Vexere)
const priceUsd = (raw, rate) => { const n = Number(raw); return raw !== '' && raw != null && Number.isInteger(n) && n >= 0 && n <= 10000 ? n * rate : null; };

async function saveTrip(env, url, form) {
  const db = env.DB;
  const rate = await usdRate(env);
  const id = str(form.get('id'), 80);
  const v = {
    route_id: str(form.get('route_id'), 60), operator_id: str(form.get('operator_id'), 60), bus_type: str(form.get('bus_type'), 60),
    departure: str(form.get('departure'), 5), arrival: str(form.get('arrival'), 5), arrives_next_day: form.get('arrives_next_day') ? 1 : 0,
    price: priceUsd(form.get('price_usd'), rate), seats_total: form.get('seats_total') === '' || form.get('seats_total') == null ? null : Number(form.get('seats_total')),
    pickup: str(form.get('pickup')), dropoff: str(form.get('dropoff')), active: form.get('active') ? 1 : 0,
  };
  const bad = (msg) => tripForm(env, url, id || null, v, msg);
  if (!TIME.test(v.departure) || !TIME.test(v.arrival)) return bad('Giờ đi và giờ đến phải có dạng HH:MM.');
  if (v.price === null) return bad('Giá vé là số đô la chẵn, không âm.');
  if (v.seats_total !== null && (!Number.isInteger(v.seats_total) || v.seats_total < 0)) return bad('Số ghế phải là số nguyên, không âm.');
  const [r, o, b] = await db.batch([
    db.prepare('SELECT id FROM routes WHERE id = ?').bind(v.route_id), db.prepare('SELECT id FROM operators WHERE id = ?').bind(v.operator_id), db.prepare('SELECT id FROM bus_types WHERE id = ?').bind(v.bus_type),
  ]);
  if (!r.results.length || !o.results.length || !b.results.length) return bad('Chiều xe, nhà xe hoặc loại xe không hợp lệ.');
  let dur = minutes(v.arrival) - minutes(v.departure);
  if (dur <= 0 && !v.arrives_next_day) v.arrives_next_day = 1;
  if (v.arrives_next_day) dur += 1440;
  v.duration_minutes = dur;
  const cols = ['route_id', 'operator_id', 'bus_type', 'departure', 'arrival', 'arrives_next_day', 'duration_minutes', 'price', 'seats_total', 'pickup', 'dropoff', 'active'];
  if (id) {
    const res = await db.prepare(`UPDATE trips SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((c) => v[c]), id).run();
    if (!res.meta.changes) return bad('Không thấy chuyến này để sửa.');
  } else {
    const newId = await uniqueId(db, 'trips', `${v.route_id}-${v.operator_id}-${v.departure.replace(':', '')}`);
    await db.prepare(`INSERT INTO trips (id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`).bind(newId, ...cols.map((c) => v[c])).run();
  }
  return redirect(`/admin/chuyen/?route=${encodeURIComponent(v.route_id)}&msg=saved`);
}

async function tripAction(env, id, action) {
  const db = env.DB;
  const t = await db.prepare('SELECT * FROM trips WHERE id = ?').bind(id).first();
  if (!t) return redirect('/admin/chuyen/');
  const back = (msg) => redirect(`/admin/chuyen/?route=${encodeURIComponent(t.route_id)}&msg=${msg}`);
  if (action === 'bat-tat') { await db.prepare('UPDATE trips SET active = 1 - active WHERE id = ?').bind(id).run(); return back('toggled'); }
  if (action === 'xoa') {
    const used = await db.prepare('SELECT 1 FROM bookings WHERE trip_id = ? LIMIT 1').bind(id).first();
    if (used) return back('has_bookings');
    await db.prepare('DELETE FROM trips WHERE id = ?').bind(id).run();
    return back('deleted');
  }
  if (action === 'nhan-ban') {
    const newId = await uniqueId(db, 'trips', `${t.id}-ban-sao`);
    await db.prepare(`INSERT INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, seats_total, pickup, dropoff, active)
      SELECT ?, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, seats_total, pickup, dropoff, 0 FROM trips WHERE id = ?`).bind(newId, id).run();
    return redirect(`/admin/chuyen/${encodeURIComponent(newId)}?msg=copied`);
  }
  return back('');
}

// ---- Nhà xe và loại xe (giống nhau nên dùng chung) ----
const KINDS = {
  'nha-xe': {
    table: 'operators', ref: 'operator_id', title: 'Nhà xe', one: 'nhà xe', active: 'ops', hasActive: true,
    fields: [
      { name: 'name', label: 'Tên nhà xe', required: true },
      { name: 'phone', label: 'Số điện thoại', hint: 'chỉ để bạn tra cứu, không hiện trên trang khách' },
      { name: 'rating', label: 'Điểm đánh giá', hint: 'không bắt buộc, từ 1 đến 5; để trống thì không hiện', type: 'number' },
      { name: 'description', label: 'Ghi chú', type: 'textarea' },
    ],
    photo: true, // ảnh xe, lưu trong R2, cột cover_key
  },
  'loai-xe': {
    table: 'bus_types', ref: 'bus_type', title: 'Loại xe', one: 'loại xe', active: 'types', hasActive: false,
    fields: [{ name: 'name', label: 'Tên loại xe', required: true, hint: 'ví dụ: Giường nằm 40 chỗ, Limousine 9 chỗ' }],
    names: true, // tên theo từng ngôn ngữ, lưu JSON trong cột names
  },
};

async function kindList(env, url, kind) {
  const k = KINDS[kind];
  const list = (await env.DB.prepare(`SELECT x.*, (SELECT COUNT(*) FROM trips WHERE ${k.ref} = x.id) AS n FROM ${k.table} x${k.table === 'operators' ? " WHERE x.id != 'vexere'" : ''} ORDER BY x.name`).all()).results;
  const rows = list.map((x) => `<tr class="${k.hasActive && !x.active ? 'off' : ''}"><td>${x.cover_key ? `<img src="${esc(mediaUrl(x.cover_key))}" alt="" style="width:56px;height:40px;object-fit:cover;border-radius:6px;float:left;margin-right:10px">` : ''}<b>${esc(x.name)}</b>${x.phone ? `<div class="hint">${esc(x.phone)}</div>` : ''}</td>
<td>${x.n} chuyến</td>${k.hasActive ? `<td>${x.active ? '<span class="badge">Đang bật</span>' : '<span class="badge off">Đang tắt</span>'}</td>` : ''}
<td><div class="row"><a class="btn" href="/admin/${kind}/${encodeURIComponent(x.id)}">Sửa</a>
${k.hasActive ? toggleBtn(`/admin/${kind}/${encodeURIComponent(x.id)}/bat-tat`, x.active) : ''}${x.n ? '' : deleteBtn(`/admin/${kind}/${encodeURIComponent(x.id)}/xoa`, x.name)}</div></td></tr>`).join('');
  const body = `<h1>${k.title}</h1><p><a class="btn btn-p" href="/admin/${kind}/moi">+ Thêm ${k.one}</a>${k.hasActive ? ' <span class="hint">Tắt nhà xe thì mọi chuyến của nhà xe đó ẩn khỏi trang khách.</span>' : ''}</p>
<div class="scroll"><table><thead><tr><th>Tên</th><th>Số chuyến</th>${k.hasActive ? '<th>Trạng thái</th>' : ''}<th></th></tr></thead><tbody>${rows || `<tr><td colspan="4" class="muted">Chưa có ${k.one} nào.</td></tr>`}</tbody></table></div>`;
  return html(layout(k.title, body, { active: k.active, flash: flashOf(url) }));
}

async function kindForm(env, kind, id, values = null, error = '') {
  const k = KINDS[kind];
  let x = values;
  if (!x && id) {
    x = await env.DB.prepare(`SELECT * FROM ${k.table} WHERE id = ?`).bind(id).first();
    if (!x) return html(layout('Không thấy', `<h1>Không thấy ${k.one} này</h1>`), { status: 404 });
  }
  x = x || { active: 1 };
  const field = (f) => `<label>${esc(f.label)}${f.hint ? ` <span class="hint">${esc(f.hint)}</span>` : ''}${f.type === 'textarea'
    ? `<textarea name="${f.name}" maxlength="500">${esc(x[f.name] || '')}</textarea>`
    : `<input name="${f.name}"${f.type === 'number' ? ' type="number" min="1" max="5" step="0.1"' : ' maxlength="120"'}${f.required ? ' required' : ''} value="${esc(x[f.name] ?? '')}">`}</label>`;
  const body = `<h1>${id ? 'Sửa' : 'Thêm'} ${k.one}</h1><div class="card"><form class="f" method="post" action="/admin/${kind}/luu"${k.photo ? ' enctype="multipart/form-data"' : ''}>
<input type="hidden" name="id" value="${esc(id || '')}">${k.fields.map(field).join('')}
${k.names ? namesFields(x.names) : ''}
${k.photo ? photoField(x.cover_key) : ''}
${k.hasActive ? `<label class="chk"><input type="checkbox" name="active" value="1"${x.active ? ' checked' : ''}> Đang bật</label>` : ''}
<div class="row"><button class="btn btn-p">Lưu</button><a class="btn" href="/admin/${kind}/">Hủy</a></div></form></div>`;
  return html(layout(k.title, body, { active: k.active, error }), { status: error ? 400 : 200 });
}

// Ảnh xe của nhà xe: hiện nhỏ cạnh tên nhà xe trên trang khách
const PHOTO_MAX = 3 * 1024 * 1024;
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
// Khóa bắt đầu bằng / là ảnh có sẵn trong thư mục public của trang, còn lại là ảnh trong R2
const mediaUrl = (key) => key.startsWith('/') ? key : `/media/${key.split('/').map(encodeURIComponent).join('/')}`;
function photoField(key) {
  return `<label>Ảnh xe <span class="hint">JPG, PNG hoặc WebP, tối đa 3 MB. Nên dùng ảnh ngang, ảnh do nhà xe gửi hoặc bạn tự chụp.</span>
${key ? `<a href="${esc(mediaUrl(key))}" target="_blank" rel="noopener"><img src="${esc(mediaUrl(key))}" alt="" style="display:block;max-width:240px;max-height:160px;border-radius:8px;margin:6px 0"></a>` : ''}
<input type="file" name="cover" accept="image/jpeg,image/png,image/webp"></label>
${key ? '<label class="chk"><input type="checkbox" name="cover_remove" value="1"> Xóa ảnh hiện tại</label>' : ''}`;
}

// Kiểm tra file ảnh bằng vài byte đầu, không tin phần mở rộng hay loại file trình duyệt gửi
async function readPhoto(file) {
  if (!file || typeof file === 'string' || !file.size) return { none: true };
  if (file.size > PHOTO_MAX) return { error: 'Ảnh lớn hơn 3 MB, bạn thu nhỏ ảnh rồi tải lại nha.' };
  const buf = await file.arrayBuffer();
  const b = new Uint8Array(buf.slice(0, 12));
  let type = null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) type = 'image/jpeg';
  else if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) type = 'image/png';
  else if (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') type = 'image/webp';
  if (!type) return { error: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.' };
  return { buf, type };
}

// Ô nhập tên loại xe theo ngôn ngữ (thiếu thì khách thấy tên tiếng Anh, rồi tên tiếng Việt)
function namesFields(raw) {
  let o = {};
  try { o = typeof raw === 'string' ? JSON.parse(raw) : raw || {}; } catch { o = {}; }
  return `<details class="card" style="margin:0"${Object.keys(o).length ? '' : ' open'}><summary><b>Tên theo ngôn ngữ khác</b> <span class="hint">nên có ít nhất tiếng Anh</span></summary>
<div class="f" style="margin-top:10px">${LANGS.filter((l) => l.code !== 'vi').map((l) => `<label>${esc(l.name)}<input name="name_${l.code}" maxlength="120" lang="${l.code}" value="${esc(o[l.code] || '')}"></label>`).join('')}</div></details>`;
}

async function saveKind(env, kind, form) {
  const k = KINDS[kind];
  const id = str(form.get('id'), 60);
  const v = {};
  for (const f of k.fields) v[f.name] = str(form.get(f.name), f.type === 'textarea' ? 500 : 120);
  if (k.hasActive) v.active = form.get('active') ? 1 : 0;
  if (k.names) {
    const names = {};
    for (const l of LANGS) if (l.code !== 'vi') { const n = str(form.get(`name_${l.code}`), 120); if (n) names[l.code] = n; }
    v.names = Object.keys(names).length ? JSON.stringify(names) : null;
  }
  if ('rating' in v) {
    v.rating = v.rating === '' ? null : Number(v.rating);
    if (v.rating !== null && !(v.rating >= 1 && v.rating <= 5)) return kindForm(env, kind, id || null, v, 'Điểm đánh giá phải từ 1 đến 5.');
  }
  if (!v.name) return kindForm(env, kind, id || null, v, 'Cần nhập tên.');
  const rowId = id || await uniqueId(env.DB, k.table, slugify(v.name));
  let oldKey = null;
  if (k.photo) {
    const photo = await readPhoto(form.get('cover'));
    if (photo.error) return kindForm(env, kind, id || null, v, photo.error);
    oldKey = id ? (await env.DB.prepare(`SELECT cover_key FROM ${k.table} WHERE id = ?`).bind(id).first())?.cover_key || null : null;
    if (!photo.none) {
      const key = `${kind}/${rowId}/${Date.now()}.${PHOTO_TYPES[photo.type]}`;
      await env.MEDIA.put(key, photo.buf, { httpMetadata: { contentType: photo.type } });
      v.cover_key = key;
    } else if (form.get('cover_remove')) v.cover_key = null;
    else oldKey = null; // giữ ảnh cũ
  }
  const cols = Object.keys(v);
  if (id) await env.DB.prepare(`UPDATE ${k.table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((c) => v[c]), id).run();
  else await env.DB.prepare(`INSERT INTO ${k.table} (id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`).bind(rowId, ...cols.map((c) => v[c])).run();
  if (oldKey && oldKey !== v.cover_key && !oldKey.startsWith('/')) await env.MEDIA.delete(oldKey).catch(() => {});
  return redirect(`/admin/${kind}/?msg=saved`);
}

async function kindAction(env, kind, id, action) {
  const k = KINDS[kind];
  if (action === 'bat-tat' && k.hasActive) { await env.DB.prepare(`UPDATE ${k.table} SET active = 1 - active WHERE id = ?`).bind(id).run(); return redirect(`/admin/${kind}/?msg=toggled`); }
  if (action === 'xoa') {
    const used = await env.DB.prepare(`SELECT 1 FROM trips WHERE ${k.ref} = ? LIMIT 1`).bind(id).first();
    if (used) return redirect(`/admin/${kind}/?msg=in_use`);
    const row = k.photo ? await env.DB.prepare(`SELECT cover_key FROM ${k.table} WHERE id = ?`).bind(id).first() : null;
    await env.DB.prepare(`DELETE FROM ${k.table} WHERE id = ?`).bind(id).run();
    if (row?.cover_key && !row.cover_key.startsWith('/')) await env.MEDIA.delete(row.cover_key).catch(() => {});
    return redirect(`/admin/${kind}/?msg=deleted`);
  }
  return redirect(`/admin/${kind}/`);
}

// ---- Tin nhắn ----
async function messages(env, url) {
  const list = (await env.DB.prepare('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 200').all()).results;
  const rows = list.map((m) => `<div class="card"${m.is_read ? ' style="opacity:.7"' : ''}><div class="row" style="justify-content:space-between"><div><b>${esc(m.name)}</b> · <a href="tel:${esc(m.phone.replace(/[^\d+]/g, ''))}">${esc(m.phone)}</a>${m.email ? ` · ${esc(m.email)}` : ''}
<div class="hint">${esc(m.created_at)} (giờ UTC)${m.is_read ? '' : ' · <span class="badge">Mới</span>'}</div></div>
<div class="row">${m.is_read ? '' : `<form class="inline" method="post" action="/admin/tin-nhan/${m.id}/da-doc"><button class="btn">Đã đọc</button></form>`}${deleteBtn(`/admin/tin-nhan/${m.id}/xoa`, 'tin nhắn')}</div></div>
<p style="white-space:pre-wrap;margin:10px 0 0">${esc(m.message)}</p></div>`).join('');
  return html(layout('Tin nhắn', `<h1>Tin nhắn từ form liên hệ</h1>${rows || '<p class="muted">Chưa có tin nhắn nào.</p>'}`, { active: 'msgs', flash: flashOf(url) }));
}

async function messageAction(env, id, action) {
  if (action === 'da-doc') await env.DB.prepare('UPDATE contact_messages SET is_read = 1 WHERE id = ?').bind(id).run();
  if (action === 'xoa') await env.DB.prepare('DELETE FROM contact_messages WHERE id = ?').bind(id).run();
  return redirect(`/admin/tin-nhan/?msg=${action === 'xoa' ? 'deleted' : 'saved'}`);
}

// ---- Bộ định tuyến ----
export async function handleAdmin(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/admin';
  const secure = url.protocol === 'https:';
  const method = request.method;

  if (path === '/admin' && url.pathname === '/admin') return redirect('/admin/');
  if (!env.ADMIN_PASSWORD) return loginPage('', true);
  if (method === 'POST' && !sameOrigin(request)) return new Response('Yêu cầu không hợp lệ', { status: 403 });

  if (path === '/admin/dang-nhap') {
    if (method !== 'POST') return redirect('/admin/');
    const ip = clientIp(request);
    if (await tooManyFails(env.DB, ip)) return loginPage('Sai mật khẩu quá nhiều lần. Bạn thử lại sau 15 phút.');
    const form = await request.formData().catch(() => new FormData());
    if (!(await checkPassword(env, form.get('password')))) {
      await recordFail(env.DB, ip);
      return loginPage('Mật khẩu không đúng.');
    }
    await clearFails(env.DB, ip);
    return redirect('/admin/', { 'set-cookie': await sessionCookie(env, secure) });
  }

  if (!(await isLoggedIn(request, env))) return loginPage();

  if (path === '/admin/dang-xuat' && method === 'POST') return redirect('/admin/', { 'set-cookie': clearCookie(secure) });

  const form = method === 'POST' ? await request.formData().catch(() => new FormData()) : null;
  if (path === '/admin') return dashboard(env, url);
  if (path === '/admin/cai-dat' && form) return saveSettings(env, form);

  if (path === '/admin/chuyen') return tripsList(env, url);
  if (path === '/admin/chuyen/moi') return tripForm(env, url, null);
  if (path === '/admin/chuyen/luu' && form) return saveTrip(env, url, form);
  let m = path.match(/^\/admin\/chuyen\/([^/]+)(?:\/(bat-tat|xoa|nhan-ban))?$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    if (m[2] && form) return tripAction(env, id, m[2]);
    if (!m[2]) {
      const res = await tripForm(env, url, id);
      return url.searchParams.get('msg') === 'copied' && res.status === 200 ? html((await res.text()).replace('<main><div class="w">', `<main><div class="w"><div class="flash">${MESSAGES.copied}</div>`)) : res;
    }
  }

  m = path.match(/^\/admin\/(nha-xe|loai-xe)(?:\/([^/]+))?(?:\/(bat-tat|xoa))?$/);
  if (m) {
    const [, kind, rawId, action] = m;
    if (!rawId) return kindList(env, url, kind);
    if (rawId === 'moi') return kindForm(env, kind, null);
    if (rawId === 'luu' && form) return saveKind(env, kind, form);
    const id = decodeURIComponent(rawId);
    if (action && form) return kindAction(env, kind, id, action);
    if (!action) return kindForm(env, kind, id);
  }

  if (path === '/admin/ban-do') return form ? saveMapSettings(env, form) : mapSettingsPage(env, url);
  if (path === '/admin/diem-don') return stopsPage(env, url);
  if (path === '/admin/diem-don/sua') return stopEditPage(env, url);
  if (path === '/admin/diem-don/mo-link') return resolveMapsLink(url);
  if (path === '/admin/diem-don/luu' && form) return saveStop(env, form);
  if (path === '/admin/diem-don/xoa' && form) return deleteStop(env, form);
  if (path === '/admin/thong-tin') return form ? X.saveContact(env, url, form) : X.contactPage(env, url);
  if (path === '/admin/email') return form ? X.saveEmail(env, url, form) : X.emailPage(env, url);
  if (path === '/admin/email/thu' && form) return X.testEmail(env, url);
  if (path === '/admin/email/xoa-mat-khau' && form) return X.clearEmailPass(env);

  if (path === '/admin/cau-hoi') return X.faqList(env, url);
  if (path === '/admin/cau-hoi/moi') return X.faqForm(env, null);
  if (path === '/admin/cau-hoi/luu' && form) return X.saveFaq(env, form);
  m = path.match(/^\/admin\/cau-hoi\/(\d+)(?:\/(bat-tat|xoa))?$/);
  if (m) {
    if (m[2] && form) return X.faqAction(env, Number(m[1]), m[2]);
    if (!m[2]) return X.faqForm(env, Number(m[1]));
  }

  if (path === '/admin/dat-ve') return X.bookingList(env, url);
  m = path.match(/^\/admin\/dat-ve\/([A-Z0-9]{4,12})(?:\/(luu|xoa))?$/);
  if (m) {
    if (m[2] === 'luu' && form) return X.saveBooking(env, url, m[1], form);
    if (m[2] === 'xoa' && form) return X.deleteBooking(env, m[1]);
    if (!m[2]) return X.bookingDetail(env, url, m[1]);
  }

  if (path === '/admin/vexere') return vexereAdmin(env, url);
  if (path === '/admin/vexere/cap-nhat' && form) return vexereRunNow(env);
  if (path === '/admin/vexere/thu' && method === 'GET') return vexereProbe(env, url);

  if (path === '/admin/tin-nhan') return messages(env, url);
  m = path.match(/^\/admin\/tin-nhan\/(\d+)\/(da-doc|xoa)$/);
  if (m && form) return messageAction(env, Number(m[1]), m[2]);

  return html(layout('Không thấy trang', '<h1>Không thấy trang này</h1><p><a href="/admin/">Về tổng quan</a></p>'), { status: 404 });
}
