// Lấy chuyến Huế ⇄ Phong Nha từ Vexere, lưu vào D1 (bảng vexere_trips), chạy 2 tiếng một lần bằng Cron.
// Chưa hiện trên trang khách; xem và cập nhật bằng tay ở /admin/vexere/.
//
// Cách lấy (theo monitor.py của HK Buslines):
//   1. GET https://vexere.com, lấy token trong "serverAuthorization":{"accessToken":"..."}
//   2. GET route API với Bearer token, Origin/Referer vexere.com, lọc theo mã thành phố và ngày (+07:00)
//   3. Gặp 401 thì lấy token mới và thử lại một lần.
import { esc } from '../src/shared/render.js';
import { html, layout, redirect } from './admin.js';

const HOME_URL = 'https://vexere.com';
const ROUTE_API = 'https://internal-vroute-cmc.vexere.com/v2/route';
const HUE_ID = 57;          // Huế trên Vexere
const PHONG_NHA_ID = 114261; // Phong Nha trên Vexere
const DAYS = 7;             // số ngày lấy, tính cả hôm nay
const PAGE_SIZE = 50;
const DELAY_MS = 300;       // nghỉ giữa hai lần gọi Vexere
const TOKEN_MARGIN_SEC = 120;
const TZ = 7;
// Gói Free cho 50 request ra ngoài mỗi lần chạy. Chừa chỗ cho token và thử lại.
const MAX_FETCHES = 45;
const LOCK_MS = 10 * 60 * 1000;

export const DIRECTIONS = [
  { dir: 'hue-phongnha', label: 'Huế → Phong Nha', from: HUE_ID, to: PHONG_NHA_ID },
  { dir: 'phongnha-hue', label: 'Phong Nha → Huế', from: PHONG_NHA_ID, to: HUE_ID },
];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const TOKEN_MARKER = '"serverAuthorization":{"accessToken":"';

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
    const tokenBox = { token: await getToken(env.DB, ctx, false) };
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
      const fatal = [401, 403, 429].includes(res.status);
      const err = new Error(`HTTP ${res.status} từ Vexere${res.text ? `: ${res.text.slice(0, 200)}` : ''}`);
      err.fatal = fatal;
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

/** Token còn hạn trong D1 thì dùng lại; không thì tải trang chủ vexere lấy token mới. */
async function getToken(db, ctx, forceNew) {
  if (!forceNew) {
    const row = await db.prepare("SELECT value FROM vexere_meta WHERE key = 'token'").first();
    try {
      const saved = row?.value ? JSON.parse(row.value) : null;
      const left = (saved?.exp || 0) - Math.floor(Date.now() / 1000);
      if (saved?.token && left > TOKEN_MARGIN_SEC) {
        log('info', 'Dùng lại token', { secs_left: left });
        return saved.token;
      }
    } catch { /* hỏng thì lấy mới */ }
  }
  const token = await scrapeToken(ctx);
  const exp = jwtExp(token);
  log('info', 'Lấy token mới', { exp, secs_left: exp ? exp - Math.floor(Date.now() / 1000) : null });
  await db.prepare(`INSERT INTO vexere_meta (key, value, updated_at) VALUES ('token', ?, ?)
      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
    .bind(JSON.stringify({ token, exp: exp || Math.floor(Date.now() / 1000) + 600 }), new Date().toISOString()).run();
  return token;
}

// Đọc trang chủ từng phần và dừng ngay khi thấy token, đỡ CPU trên gói Free.
async function scrapeToken(ctx) {
  ctx.fetches++;
  const res = await fetch(HOME_URL, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8' },
    redirect: 'follow',
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    throw fatal(`Trang chủ vexere trả HTTP ${res.status}${challenge(text) ? ' (có vẻ bị Cloudflare/captcha chặn)' : ''}: ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '', head = '', total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      const chunk = decoder.decode(value, { stream: true });
      if (head.length < 500) head += chunk.slice(0, 500 - head.length);
      buf += chunk;
      const i = buf.indexOf(TOKEN_MARKER);
      if (i !== -1) {
        const start = i + TOKEN_MARKER.length;
        const end = buf.indexOf('"', start);
        if (end !== -1) {
          reader.cancel().catch(() => {});
          return buf.slice(start, end);
        }
        buf = buf.slice(i); // token bị cắt giữa hai phần, chờ phần sau
      } else {
        buf = buf.slice(-TOKEN_MARKER.length); // giữ đuôi phòng marker bị cắt đôi
      }
    }
  } finally {
    try { reader.releaseLock(); } catch { /* bỏ qua */ }
  }
  throw fatal(`Không thấy token trong trang chủ vexere (${total} byte)${challenge(head) ? ', có vẻ bị Cloudflare/captcha chặn' : ''}. Đầu trang: ${head.replace(/\s+/g, ' ').slice(0, 200)}`);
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
      log('warn', '401 từ Vexere, lấy token mới');
      await res.body?.cancel();
      tokenBox.token = await getToken(db, ctx, true);
      continue;
    }
    const text = await res.text().catch(() => '');
    if (res.status !== 200) return { status: res.status, data: null, text };
    try { return { status: 200, data: JSON.parse(text), text: null }; } catch { return { status: 599, data: null, text: `JSON lỗi: ${text.slice(0, 300)}` }; }
  }
  return { status: 401, data: null, text: 'Vẫn 401 sau khi lấy token mới' };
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
const money = (n) => (n ? `${Number(n).toLocaleString('vi-VN')}đ` : '–');

export async function vexereAdmin(env, url) {
  const db = env.DB;
  const days = vnDates(DAYS);
  const date = days.includes(url.searchParams.get('date')) ? url.searchParams.get('date') : days[0];
  const dir = DIRECTIONS.find((d) => d.dir === url.searchParams.get('dir')) || DIRECTIONS[0];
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
<p class="muted">Tự cập nhật 2 tiếng một lần, ${DAYS} ngày tới, cả hai chiều. Chưa hiện trên trang khách.</p>
<div class="card"><div class="row" style="justify-content:space-between">
<div>${last ? `Lần gần nhất: <b>${esc(vnTime(last.started_at))}</b> (${last.trigger === 'cron' ? 'tự động' : 'bấm tay'}) · ${last.ok ? '<span class="badge">ổn</span>' : '<span class="badge off" style="color:#b91c1c">lỗi</span>'} · ${last.trips_saved} chuyến · ${last.requests} lần gọi` : 'Chưa chạy lần nào.'}</div>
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

<h2>Kiểm tra</h2>
<div class="card"><p>Xem dữ liệu gốc Vexere trả về (để kiểm tra Vexere có chặn không và tên các trường): <a href="/admin/vexere/thu?dir=${dir.dir}&date=${date}" target="_blank" rel="noopener">mở dữ liệu gốc ${esc(dir.label)} ${esc(date)}</a></p></div>

<h2>10 lần chạy gần nhất</h2>
<div class="scroll"><table><tr><th>Lúc</th><th>Cách</th><th>Kết quả</th><th>Chuyến</th><th>Gọi</th><th>Ghi chú</th></tr>
${runs.results.map((r) => `<tr><td>${esc(vnTime(r.started_at))}</td><td>${r.trigger === 'cron' ? 'tự động' : 'bấm tay'}</td><td>${r.ok ? 'ổn' : '<b style="color:#b91c1c">lỗi</b>'}</td><td>${r.trips_saved}</td><td>${r.requests}</td><td class="hint">${esc(r.message || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Chưa có.</td></tr>'}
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
    const tokenBox = { token: await getToken(env.DB, ctx, false) };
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
const challenge = (t) => /cf-chl|challenge-platform|Just a moment|captcha|Attention Required/i.test(t || '');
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
