// Lấy chuyến Huế ⇄ Phong Nha từ Vexere, lưu vào D1 (bảng vexere_trips).
// Chưa hiện trên trang khách; xem và cập nhật bằng tay ở /admin/vexere/.
//
// Vexere chặn IP Cloudflare ở trang chủ (HTTP 403), nên Worker không tự lấy token được.
// Cách làm:
//   1. VPS chạy scripts/vexere_token_push.py 2 tiếng một lần: tải vexere.com, lấy token
//      "serverAuthorization":{"accessToken":"..."}, POST lên /api/vexere/token (khoá riêng).
//   2. Worker lưu token vào vexere_meta rồi chạy cập nhật ngay: gọi route API với Bearer token,
//      Origin/Referer vexere.com, lọc theo mã thành phố và ngày (+07:00), lưu vào D1.
// Khoá gửi token được tính từ ADMIN_PASSWORD (không cần secret mới), hiện ở /admin/vexere/.
import { esc } from '../src/shared/render.js';
import { html, layout, redirect } from './admin.js';

const ROUTE_API = 'https://internal-vroute-cmc.vexere.com/v2/route';
const HUE_ID = 57;          // Huế trên Vexere
const PHONG_NHA_ID = 114261; // Phong Nha trên Vexere
const DAYS = 7;             // số ngày lấy, tính cả hôm nay
const PAGE_SIZE = 50;
const DELAY_MS = 300;       // nghỉ giữa hai lần gọi Vexere
const TOKEN_MARGIN_SEC = 120;
const TZ = 7;
// Gói Free cho 50 request ra ngoài mỗi lần chạy.
const MAX_FETCHES = 45;
const LOCK_MS = 10 * 60 * 1000;

export const DIRECTIONS = [
  { dir: 'hue-phongnha', label: 'Huế → Phong Nha', from: HUE_ID, to: PHONG_NHA_ID },
  { dir: 'phongnha-hue', label: 'Phong Nha → Huế', from: PHONG_NHA_ID, to: HUE_ID },
];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

const log = (level, msg, data) => {
  const line = JSON.stringify({ tag: 'vexere', level, msg, ...(data || {}) });
  if (level === 'error') console.error(line); else if (level === 'warn') console.warn(line); else console.log(line);
};

// ───────────── Cập nhật ─────────────

/** Lấy chuyến cho cả hai chiều × DAYS ngày tới rồi ghi vào D1. opts.dir / opts.date: chỉ chạy một phần. */
export async function runVexereUpdate(env, trigger, opts = {}) {
  const runId = new Date().toISOString();
  const ctx = { fetches: 0, lastCallAt: 0 };
  const result = { ok: true, run_id: runId, trigger, days: [], trips_saved: 0, requests: 0, errors: [], warnings: [] };
  const dirs = DIRECTIONS.filter((d) => !opts.dir || d.dir === opts.dir);
  const dates = opts.date ? [opts.date] : vnDates(DAYS);

  if (!(await acquireLock(env.DB, runId))) {
    result.ok = false;
    result.errors.push('Một lần cập nhật khác đang chạy. Thử lại sau vài phút.');
    return result;
  }
  log('info', 'Bắt đầu', { run_id: runId, trigger, dirs: dirs.map((d) => d.dir), dates });
  try {
    await env.DB.prepare('DELETE FROM vexere_trips WHERE travel_date < ?').bind(vnDates(1)[0]).run();
    const tokenBox = { token: await getToken(env.DB) };
    let stop = false;
    for (const route of dirs) {
      for (const date of dates) {
        if (stop) break;
        if (ctx.fetches >= MAX_FETCHES) {
          result.warnings.push(`Dừng sớm vì gần chạm giới hạn ${MAX_FETCHES} request mỗi lần chạy.`);
          stop = true;
          break;
        }
        const day = { dir: route.dir, date, trips: 0, pages: 0, ok: true };
        try {
          const trips = await fetchDay(env.DB, ctx, route, date, tokenBox, day);
          await saveDay(env.DB, route.dir, date, trips, runId);
          day.trips = trips.length;
          result.trips_saved += trips.length;
        } catch (err) {
          day.ok = false;
          day.error = String(err?.message || err);
          result.ok = false;
          result.errors.push(`${route.dir} ${date}: ${day.error}`);
          log('error', 'Lỗi một ngày', { dir: route.dir, date, error: day.error });
          if (err?.fatal) stop = true; // bị chặn hoặc không có token: chạy tiếp cũng vô ích
        }
        result.days.push(day);
      }
    }
  } catch (err) {
    result.ok = false;
    result.errors.push(String(err?.message || err));
    log('error', 'Cập nhật lỗi', { error: String(err?.stack || err) });
  } finally {
    result.requests = ctx.fetches;
    await saveRun(env.DB, result);
    await releaseLock(env.DB, runId);
  }
  log(result.ok ? 'info' : 'warn', 'Xong', { run_id: runId, ok: result.ok, trips: result.trips_saved, requests: result.requests, errors: result.errors, warnings: result.warnings });
  return result;
}

async function fetchDay(db, ctx, route, date, tokenBox, day) {
  const out = [];
  const seen = new Set();
  for (let page = 1; page <= 20; page++) {
    const res = await routeGet(db, ctx, routeUrl(route, date, page), tokenBox);
    if (res.status !== 200) {
      const why = {
        401: 'Vexere từ chối token (401): token hết hạn hoặc không hợp lệ. Chờ VPS gửi token mới.',
        403: 'API chuyến Vexere chặn IP Cloudflare (HTTP 403). Cần chuyển sang cách để VPS lấy cả chuyến.',
        429: 'Vexere báo gọi quá nhiều (HTTP 429). Thử lại sau.',
      }[res.status];
      const err = new Error(why || `HTTP ${res.status} từ API chuyến Vexere${res.text ? `: ${res.text.replace(/\s+/g, ' ').slice(0, 200)}` : ''}`);
      err.fatal = !!why;
      throw err;
    }
    const items = Array.isArray(res.data?.data) ? res.data.data : [];
    for (const item of items) {
      for (const t of parseItem(item, route.dir, date)) {
        if (seen.has(t.trip_key)) continue;
        seen.add(t.trip_key);
        out.push(t);
      }
    }
    day.pages = page;
    if (page >= (Number(res.data?.total_pages) || 1) || !items.length) break;
  }
  log('info', 'Lấy xong một ngày', { dir: route.dir, date, trips: out.length, pages: day.pages });
  return out;
}

/**
 * Đổi một item của Vexere thành các dòng chuyến.
 * Giờ đi, loại xe, số ghế lấy theo monitor.py (đã chạy thật).
 * Tên nhà xe và giá CHƯA kiểm chứng: thử vài tên trường hay gặp; xem /admin/vexere/thu để chỉnh.
 */
export function parseItem(item, dir, date) {
  const r = item?.route || {};
  const schedules = Array.isArray(r.schedules) ? r.schedules : [];
  if (!schedules.length) return [];
  const idIndex = item.idIndex != null ? String(item.idIndex) : String(r.id ?? '');
  const company = item.company || r.company || {};
  return schedules.map((sch, i) => {
    const avail = toInt(sch.available_seats) ?? 0;
    const fare = sch.fare || r.fare || item.fare || {};
    const price = firstInt(fare.discount, fare.final, fare.sale, fare.price, fare.min, fare.original, sch.price, sch.min_fare, r.min_fare, item.price);
    const orig = firstInt(fare.original, fare.max, sch.original_price);
    return {
      direction: dir,
      travel_date: date,
      trip_key: schedules.length === 1 ? idIndex : `${idIndex}#${i}`,
      company_id: firstInt(company.id, r.company_id, item.company_id),
      company_name: firstStr(company.name, company.label, r.company_name, item.company_name),
      route_id: toInt(r.id),
      route_name: firstStr(r.name),
      dep_time: hhmm(sch.hour, sch.minute),
      arr_time: firstStr(sch.arrival_time && String(sch.arrival_time).slice(11, 16), hhmm(sch.arrival_hour, sch.arrival_minute)),
      vehicle_type: firstStr(sch.vehicle_type, r.vehicle_type),
      price,
      price_original: orig && orig !== price ? orig : null,
      available_seats: avail,
      total_seats: toInt(sch.total_seats),
      status: avail === 0 ? 'full' : 'available',
    };
  });
}

async function saveDay(db, dir, date, trips, runId) {
  const now = new Date().toISOString();
  const upsert = db.prepare(`INSERT INTO vexere_trips (direction, travel_date, trip_key, company_id, company_name, route_id, route_name,
      dep_time, arr_time, vehicle_type, price, price_original, available_seats, total_seats, status, run_id, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
    ON CONFLICT (direction, travel_date, trip_key) DO UPDATE SET company_id = excluded.company_id, company_name = excluded.company_name,
      route_id = excluded.route_id, route_name = excluded.route_name, dep_time = excluded.dep_time, arr_time = excluded.arr_time,
      vehicle_type = excluded.vehicle_type, price = excluded.price, price_original = excluded.price_original,
      available_seats = excluded.available_seats, total_seats = excluded.total_seats, status = excluded.status,
      run_id = excluded.run_id, updated_at = excluded.updated_at`);
  const stmts = trips.map((t) => upsert.bind(t.direction, t.travel_date, t.trip_key, t.company_id, t.company_name, t.route_id, t.route_name,
    t.dep_time, t.arr_time, t.vehicle_type, t.price, t.price_original, t.available_seats, t.total_seats, t.status, runId, now));
  // Chuyến không còn trên Vexere (huỷ, ẩn) thì xoá, vì ngày này đã lấy đủ các trang.
  stmts.push(db.prepare('DELETE FROM vexere_trips WHERE direction = ? AND travel_date = ? AND run_id != ?').bind(dir, date, runId));
  await db.batch(stmts);
}

async function saveRun(db, r) {
  try {
    const msg = [...r.errors, ...r.warnings].join(' | ').slice(0, 2000) || null;
    await db.batch([
      db.prepare(`INSERT INTO vexere_runs (run_id, trigger, started_at, finished_at, ok, trips_saved, requests, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(r.run_id, r.trigger, r.run_id, new Date().toISOString(), r.ok ? 1 : 0, r.trips_saved, r.requests, msg),
      db.prepare('DELETE FROM vexere_runs WHERE id NOT IN (SELECT id FROM vexere_runs ORDER BY id DESC LIMIT 200)'),
    ]);
  } catch (err) {
    log('error', 'Không ghi được nhật ký', { error: String(err) });
  }
}

// ───────────── Gọi Vexere ─────────────

async function pace(ctx) {
  const wait = ctx.lastCallAt + DELAY_MS - Date.now();
  if (ctx.lastCallAt && wait > 0) await new Promise((r) => setTimeout(r, wait));
  ctx.lastCallAt = Date.now();
}

/** Token VPS gửi lên, lưu trong vexere_meta. Thiếu hoặc sắp hết hạn thì báo lỗi rõ. */
async function getToken(db) {
  const saved = await tokenInfo(db);
  if (!saved) throw fatal('Chưa có token từ VPS. Kiểm tra script vexere_token_push.py trên VPS.');
  if (saved.secs_left <= TOKEN_MARGIN_SEC) {
    throw fatal(`Token từ VPS đã hết hạn (nhận lúc ${vnTime(saved.received_at)}). Chờ VPS gửi token mới.`);
  }
  return saved.token;
}

export async function tokenInfo(db) {
  const row = await db.prepare("SELECT value FROM vexere_meta WHERE key = 'token'").first();
  try {
    const t = row?.value ? JSON.parse(row.value) : null;
    if (!t?.token) return null;
    return { ...t, secs_left: (t.exp || 0) - Math.floor(Date.now() / 1000) };
  } catch {
    return null;
  }
}

// Khoá để VPS gửi token: HMAC của ADMIN_PASSWORD, nên không cần thêm secret. Đổi mật khẩu quản trị thì khoá đổi theo.
export async function pushKey(env) {
  if (!env.ADMIN_PASSWORD) return null;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.ADMIN_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('vexere-token-push-v1'));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32);
}

const sameStr = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

const jsonRes = (data, status = 200) => new Response(JSON.stringify(data, null, 2), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});

/**
 * POST /api/vexere/token  (Authorization: Bearer <khoá ở /admin/vexere/>)
 * Thân JSON: { "token": "<accessToken>", "run": true }
 * Lưu token; run khác false thì chạy cập nhật ngay và trả kết quả.
 */
export async function handleTokenPush(request, env) {
  if (request.method !== 'POST') return jsonRes({ ok: false, error: 'Chỉ nhận POST' }, 405);
  const expected = await pushKey(env);
  const auth = request.headers.get('authorization') || '';
  if (!expected || !sameStr(auth.startsWith('Bearer ') ? auth.slice(7).trim() : '', expected)) {
    return jsonRes({ ok: false, error: 'Sai khoá' }, 401);
  }
  let body;
  try { body = await request.json(); } catch { return jsonRes({ ok: false, error: 'Thân phải là JSON' }, 400); }
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!/^[\w-]+\.[\w-]+\.[\w-]*$/.test(token) || token.length > 8000) return jsonRes({ ok: false, error: 'Token không đúng dạng JWT' }, 400);
  const exp = jwtExp(token);
  const now = Math.floor(Date.now() / 1000);
  if (exp && exp <= now) return jsonRes({ ok: false, error: 'Token đã hết hạn' }, 400);
  const received = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO vexere_meta (key, value, updated_at) VALUES ('token', ?, ?)
      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
    .bind(JSON.stringify({ token, exp: exp || now + 600, received_at: received, source: 'vps' }), received).run();
  log('info', 'Nhận token từ VPS', { exp, secs_left: exp ? exp - now : null });
  const out = { ok: true, token_exp: exp, token_secs_left: exp ? exp - now : null };
  if (body.run === false) return jsonRes(out);
  const r = await runVexereUpdate(env, 'vps');
  return jsonRes({ ...out, ok: r.ok, update: { trips_saved: r.trips_saved, requests: r.requests, errors: r.errors, warnings: r.warnings, days: r.days } }, r.ok ? 200 : 502);
}

/** Gọi route API; 401 thì lấy token mới và thử lại một lần. Trả { status, data, text }. */
async function routeGet(db, ctx, url, tokenBox) {
  for (let attempt = 0; attempt < 2; attempt++) {
    await pace(ctx);
    ctx.fetches++;
    const res = await fetch(url, {
      headers: {
        'User-Agent': UA, Accept: 'application/json, text/plain, */*', Authorization: `Bearer ${tokenBox.token}`,
        Origin: 'https://vexere.com', Referer: 'https://vexere.com/',
      },
    });
    if (res.status === 401 && attempt === 0) {
      // Có thể VPS vừa gửi token mới trong lúc đang chạy: đọc lại một lần.
      await res.body?.cancel();
      const fresh = await tokenInfo(db);
      if (fresh?.token && fresh.token !== tokenBox.token) {
        log('warn', '401 từ Vexere, dùng token mới VPS vừa gửi');
        tokenBox.token = fresh.token;
        continue;
      }
      return { status: 401, data: null, text: '' };
    }
    const text = await res.text().catch(() => '');
    if (res.status !== 200) return { status: res.status, data: null, text };
    try { return { status: 200, data: JSON.parse(text), text: null }; } catch { return { status: 599, data: null, text: `JSON lỗi: ${text.slice(0, 300)}` }; }
  }
  return { status: 401, data: null, text: 'Vẫn 401 với token mới' };
}

function routeUrl(route, date, page) {
  const q = new URLSearchParams({
    'filter[from]': String(route.from), 'filter[to]': String(route.to), 'filter[date]': `${date}T00:00:00+07:00`,
    'filter[available_seat][min]': '0', // lấy cả chuyến hết chỗ
    'filter[available_seat][max]': '50', 'filter[fare][min]': '0', 'filter[fare][max]': '2000000',
    page: String(page), pagesize: String(PAGE_SIZE),
  });
  return `${ROUTE_API}?${q.toString().replace(/%5B/g, '[').replace(/%5D/g, ']')}`;
}

// ───────────── Khoá chống chạy trùng ─────────────

async function acquireLock(db, runId) {
  const now = Date.now();
  const res = await db.prepare(`INSERT INTO vexere_meta (key, value, updated_at) VALUES ('lock', ?, ?)
      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      WHERE CAST(json_extract(vexere_meta.value, '$.until') AS INTEGER) < ?`)
    .bind(JSON.stringify({ run_id: runId, until: now + LOCK_MS }), new Date(now).toISOString(), now).run();
  return !!res.meta?.changes;
}

async function releaseLock(db, runId) {
  try {
    await db.prepare("DELETE FROM vexere_meta WHERE key = 'lock' AND json_extract(value, '$.run_id') = ?").bind(runId).run();
  } catch (err) {
    log('error', 'Không mở được khoá', { error: String(err) });
  }
}

// ───────────── Trang quản trị /admin/vexere/ ─────────────

const vnTime = (iso) => (iso ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(iso)) : '–');
const howRan = (t) => ({ cron: 'tự động', tay: 'bấm tay', vps: 'VPS gửi token' }[t] || t || '–');
const money = (n) => (n ? `${Number(n).toLocaleString('vi-VN')}đ` : '–');

export async function vexereAdmin(env, url) {
  const db = env.DB;
  const days = vnDates(DAYS);
  const date = days.includes(url.searchParams.get('date')) ? url.searchParams.get('date') : days[0];
  const dir = DIRECTIONS.find((d) => d.dir === url.searchParams.get('dir')) || DIRECTIONS[0];
  const [tok, key] = await Promise.all([tokenInfo(db), pushKey(env)]);
  const [runs, perDay, trips] = await db.batch([
    db.prepare('SELECT * FROM vexere_runs ORDER BY id DESC LIMIT 10'),
    db.prepare('SELECT direction, travel_date, COUNT(*) AS n, SUM(status = \'full\') AS full FROM vexere_trips GROUP BY direction, travel_date'),
    db.prepare('SELECT * FROM vexere_trips WHERE direction = ? AND travel_date = ? ORDER BY dep_time, company_name').bind(dir.dir, date),
  ]);
  const count = (d, day) => perDay.results.find((r) => r.direction === d && r.travel_date === day);
  const last = runs.results[0];
  const flash = url.searchParams.get('msg') === 'ran'
    ? (last?.ok ? `Đã cập nhật: lưu ${last.trips_saved} chuyến, ${last.requests} lần gọi Vexere.` : '')
    : '';
  const error = url.searchParams.get('msg') === 'ran' && last && !last.ok ? `Lần cập nhật vừa rồi có lỗi: ${last.message || 'không rõ'}` : (url.searchParams.get('msg') === 'busy' ? 'Một lần cập nhật khác đang chạy. Thử lại sau vài phút.' : '');

  const body = `<h1>Chuyến từ Vexere</h1>
<p class="muted">VPS lấy token Vexere 2 tiếng một lần và gửi lên, trang tự lấy chuyến ${DAYS} ngày tới, cả hai chiều. Chưa hiện trên trang khách.</p>
<div class="card">${tok
    ? `Token từ VPS: nhận lúc <b>${esc(vnTime(tok.received_at))}</b>, ${tok.secs_left > TOKEN_MARGIN_SEC ? `<span class="badge">còn hạn ${esc(fmtLeft(tok.secs_left))}</span>` : '<b style="color:#b91c1c">đã hết hạn</b>, chờ VPS gửi token mới'}`
    : '<b style="color:#b91c1c">Chưa có token từ VPS.</b> Cài script trên VPS theo hướng dẫn dưới.'}</div>
<div class="card"><div class="row" style="justify-content:space-between">
<div>${last ? `Lần gần nhất: <b>${esc(vnTime(last.started_at))}</b> (${esc(howRan(last.trigger))}) · ${last.ok ? '<span class="badge">ổn</span>' : '<span class="badge off" style="color:#b91c1c">lỗi</span>'} · ${last.trips_saved} chuyến · ${last.requests} lần gọi` : 'Chưa chạy lần nào.'}</div>
<form class="inline" method="post" action="/admin/vexere/cap-nhat" onsubmit="this.querySelector('button').disabled=true;this.querySelector('button').textContent='Đang lấy, chờ khoảng nửa phút...'"><button class="btn btn-p">Cập nhật ngay</button></form>
</div>${last?.message ? `<p class="hint" style="margin:10px 0 0">${esc(last.message)}</p>` : ''}</div>

<h2>Số chuyến theo ngày</h2>
<div class="scroll"><table><tr><th>Ngày</th>${DIRECTIONS.map((d) => `<th>${esc(d.label)}</th>`).join('')}</tr>
${days.map((day) => `<tr><td>${esc(day)}</td>${DIRECTIONS.map((d) => { const c = count(d.dir, day); return `<td><a href="/admin/vexere/?dir=${d.dir}&date=${day}">${c ? `${c.n} chuyến${c.full ? ` (${c.full} hết chỗ)` : ''}` : '–'}</a></td>`; }).join('')}</tr>`).join('')}
</table></div>

<h2>${esc(dir.label)} · ${esc(date)}</h2>
<div class="scroll"><table><tr><th>Giờ đi</th><th>Nhà xe</th><th>Loại xe</th><th>Giá</th><th>Ghế còn</th><th>Cập nhật</th></tr>
${trips.results.length ? trips.results.map((t) => `<tr class="${t.status === 'full' ? 'off' : ''}"><td><b>${esc(t.dep_time || '–')}</b>${t.arr_time ? ` → ${esc(t.arr_time)}` : ''}</td>
<td>${esc(t.company_name || '–')}<div class="hint">${esc(t.route_name || '')}</div></td><td>${esc(t.vehicle_type || '–')}</td>
<td>${esc(money(t.price))}${t.price_original ? `<div class="hint"><s>${esc(money(t.price_original))}</s></div>` : ''}</td>
<td>${t.status === 'full' ? 'Hết chỗ' : `${t.available_seats ?? '–'}${t.total_seats ? ` / ${t.total_seats}` : ''}`}</td><td class="hint">${esc(vnTime(t.updated_at))}</td></tr>`).join('')
    : '<tr><td colspan="6" class="muted">Chưa có chuyến nào cho ngày này.</td></tr>'}
</table></div>

<h2>Gửi token từ VPS</h2>
<div class="card"><p>Script <code>scripts/vexere_token_push.py</code> trong repo chạy trên VPS: tải vexere.com, lấy token, gửi lên <code>${esc(url.origin)}/api/vexere/token</code>, rồi trang tự cập nhật chuyến.</p>
<p>Khoá gửi token: <code style="user-select:all">${esc(key || 'chưa đặt ADMIN_PASSWORD')}</code></p>
<p class="hint">Khoá tính từ mật khẩu quản trị. Đổi mật khẩu quản trị thì khoá đổi theo, khi đó sửa lại khoá trên VPS.</p>
<pre style="white-space:pre-wrap">VEXERE_PUSH_URL=${esc(url.origin)} VEXERE_PUSH_KEY=${esc(key || '')} python3 vexere_token_push.py
5 */2 * * * VEXERE_PUSH_URL=${esc(url.origin)} VEXERE_PUSH_KEY=... /usr/bin/python3 /opt/vexere/vexere_token_push.py &gt;&gt; /var/log/vexere_token_push.log 2&gt;&amp;1</pre></div>

<h2>Kiểm tra</h2>
<div class="card"><p>Xem dữ liệu gốc Vexere trả về (để kiểm tra Vexere có chặn không và tên các trường): <a href="/admin/vexere/thu?dir=${dir.dir}&date=${date}" target="_blank" rel="noopener">mở dữ liệu gốc ${esc(dir.label)} ${esc(date)}</a></p></div>

<h2>10 lần chạy gần nhất</h2>
<div class="scroll"><table><tr><th>Lúc</th><th>Cách</th><th>Kết quả</th><th>Chuyến</th><th>Gọi</th><th>Ghi chú</th></tr>
${runs.results.map((r) => `<tr><td>${esc(vnTime(r.started_at))}</td><td>${esc(howRan(r.trigger))}</td><td>${r.ok ? 'ổn' : '<b style="color:#b91c1c">lỗi</b>'}</td><td>${r.trips_saved}</td><td>${r.requests}</td><td class="hint">${esc(r.message || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Chưa có.</td></tr>'}
</table></div>`;
  return html(layout('Chuyến Vexere', body, { active: 'vexere', flash, error }));
}

export async function vexereRunNow(env) {
  const r = await runVexereUpdate(env, 'tay');
  if (!r.ok && r.errors.length === 1 && /đang chạy/.test(r.errors[0])) return redirect('/admin/vexere/?msg=busy');
  return redirect('/admin/vexere/?msg=ran');
}

// Gọi thẳng Vexere một trang, trả dữ liệu gốc (2 chuyến đầu) và bản đã đọc, để kiểm tra.
export async function vexereProbe(env, url) {
  const dir = DIRECTIONS.find((d) => d.dir === url.searchParams.get('dir')) || DIRECTIONS[0];
  const date = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date') || '') ? url.searchParams.get('date') : vnDates(1)[0];
  const ctx = { fetches: 0, lastCallAt: 0 };
  let out;
  try {
    const tokenBox = { token: await getToken(env.DB) };
    const apiUrl = routeUrl(dir, date, 1);
    const res = await routeGet(env.DB, ctx, apiUrl, tokenBox);
    const items = Array.isArray(res.data?.data) ? res.data.data : [];
    out = {
      ok: res.status === 200, http_status: res.status, request_url: apiUrl, total_pages: res.data?.total_pages,
      items_this_page: items.length, parsed: items.slice(0, 2).flatMap((it) => parseItem(it, dir.dir, date)),
      raw_items: items.slice(0, 2), error_body: res.status === 200 ? undefined : res.text?.slice(0, 1000),
    };
  } catch (err) {
    out = { ok: false, error: String(err?.message || err) };
  }
  return new Response(JSON.stringify(out, null, 2), {
    status: out.ok ? 200 : 502,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

// ───────────── Tiện ích ─────────────

function fmtLeft(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h} giờ ${m} phút` : `${m} phút`;
}

function vnDates(days) {
  const base = Date.now() + TZ * 3600 * 1000;
  return Array.from({ length: days }, (_, i) => new Date(base + i * 86400000).toISOString().slice(0, 10));
}

function jwtExp(token) {
  try {
    let p = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    p += '='.repeat((4 - (p.length % 4)) % 4);
    const exp = JSON.parse(atob(p)).exp;
    return Number.isFinite(exp) ? Math.floor(exp) : null;
  } catch {
    return null;
  }
}

const fatal = (msg) => Object.assign(new Error(msg), { fatal: true });
const hhmm = (h, m) => (h == null || h === '' ? null : `${String(h).padStart(2, '0')}:${String(m ?? 0).padStart(2, '0')}`);
function toInt(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}
function firstInt(...vals) {
  for (const v of vals) { const n = toInt(v); if (n != null && n > 0) return n; }
  return null;
}
function firstStr(...vals) {
  for (const v of vals) if (typeof v === 'string' && v.trim()) return v.trim();
  return null;
}
