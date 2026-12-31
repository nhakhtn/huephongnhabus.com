// Chuyến của mọi nhà xe trên Vexere cho mọi chiều trên trang (Hội An, Đà Nẵng, Huế, Phong Nha, Ninh Bình), lưu vào D1 (bảng vexere_trips).
// Trang khách hiện các chuyến này theo ngày khách chọn (worker/schedule.js); xem và cập nhật bằng tay ở /admin/vexere/.
//
// Vexere chặn IP Cloudflare, nên trang không gọi Vexere. Job trên VPS (scripts/huephongnha.py, chạy
// trong /root/tao_klook cùng job Klook) lấy chuyến 6 tiếng một lần (ngày gần lấy dày hơn ngày xa) và ghi mỗi ngày một file:
//   https://klook.nicesupport.net/klook/huephongnhabus_DD-MM-YYYY.json   (15 ngày tới)
// Cron ở đây mỗi giờ tải 15 file đó về. Chiều nào của ngày nào chưa đổi (cùng fetched_at) thì bỏ qua.
// File chưa có (404) thì bỏ qua ngày đó, giữ dữ liệu cũ.
import { esc } from '../src/shared/render.js';
import { html, layout, redirect } from './admin.js';
import { usdRate } from './booking.js';
import { toUsd, formatPrice } from '../src/i18n/ui.js';
import routesJson from '../src/data/routes.json';
import routesDevJson from '../src/data/routes-dev.json';
import citiesJson from '../src/data/cities.json';

const FEED_BASE = 'https://klook.nicesupport.net/klook/huephongnhabus_';
const DAYS = 15;             // số ngày đọc, tính cả hôm nay (khớp DAYS trong huephongnha.py)
const TZ = 7;
const LOCK_MS = 5 * 60 * 1000;
// Hạn lấy lại trên VPS (scripts/huephongnha.py, CADENCE): tuyến chính ngày 0-2 6 tiếng, 3-6 12 tiếng, 7-14 24 tiếng;
// tuyến khác ngày 0-2 12 tiếng, 3-6 24 tiếng, 7-14 48 tiếng. Cũ hơn hạn cộng 4 tiếng (VPS chạy 2 tiếng một lần) thì báo.
const MAIN_DIRS = new Set(['hue-phongnha', 'phongnha-hue']);
const staleHours = (offset, dir) => (MAIN_DIRS.has(dir) ? [6, 12, 24] : [12, 24, 48])[offset < 3 ? 0 : offset < 7 ? 1 : 2] + 4;
const MAX_TRIPS_PER_DAY = 500;
const FEED_VERSION = 1;

// Mọi chiều: trang thật (src/data/routes.json) và đang phát triển (routes-dev.json, trang /dangphattrien/); tuyến chính Huế ⇄ Phong Nha trước. Mã chiều: bỏ gạch trong mã điểm
// (hue-phong-nha -> hue-phongnha), khớp DIRECTIONS trong scripts/huephongnha.py và ROUTE_DIR trong worker/schedule.js.
const CITY_VI = Object.fromEntries(citiesJson.map((c) => [c.id, c.name]));
const DEV_IDS = new Set(routesDevJson.map((r) => r.id));
export const DIRECTIONS = [...routesJson, ...routesDevJson].map((r) => ({
  dir: `${r.from.replace(/-/g, '')}-${r.to.replace(/-/g, '')}`,
  label: `${CITY_VI[r.from] || r.from} → ${CITY_VI[r.to] || r.to}`,
  routeId: r.id,
}));

const log = (level, msg, data) => {
  const line = JSON.stringify({ tag: 'vexere', level, msg, ...(data || {}) });
  if (level === 'error') console.error(line); else if (level === 'warn') console.warn(line); else console.log(line);
};

export const feedUrl = (date) => `${FEED_BASE}${date.slice(8, 10)}-${date.slice(5, 7)}-${date.slice(0, 4)}.json`;

// ───────────── Cập nhật ─────────────

/** Đọc file JSON của 15 ngày tới trên VPS rồi ghi vào D1. force: ghi lại cả khi file chưa đổi. */
export async function runVexereUpdate(env, trigger, opts = {}) {
  const runId = new Date().toISOString();
  const result = { ok: true, run_id: runId, trigger, trips_saved: 0, requests: 0, files: 0, missing: [], unchanged: 0, errors: [], warnings: [] };
  if (!(await acquireLock(env.DB, runId))) {
    result.ok = false;
    result.errors.push('Một lần cập nhật khác đang chạy. Thử lại sau vài phút.');
    return result;
  }
  try {
    const dates = vnDates(DAYS);
    await env.DB.prepare('DELETE FROM vexere_trips WHERE travel_date < ?').bind(dates[0]).run();
    const seen = await loadSeen(env.DB);
    const stale = [];
    const files = await Promise.all(dates.map(async (date) => {
      result.requests++;
      try {
        return { date, ...(await fetchFeed(date)) };
      } catch (err) {
        return { date, error: String(err?.message || err) };
      }
    }));
    for (const [offset, f] of files.entries()) {
      if (f.status === 404) { result.missing.push(f.date); continue; }
      if (f.error) { result.ok = false; result.errors.push(`${f.date}: ${f.error}`); continue; }
      result.files++;
      for (const route of DIRECTIONS) {
        const c = f.data.chieu.find((x) => x?.dir === route.dir);
        if (!c) continue;
        const fetchedAt = toInt(c.fetched_at) || 0;
        const seenKey = `${route.dir}|${f.date}`;
        if (Date.now() / 1000 - fetchedAt > staleHours(offset, route.dir) * 3600) stale.push(`${route.label} ${f.date}`);
        if (!opts.force && seen[seenKey] === fetchedAt) { result.unchanged++; continue; }
        const trips = parseTrips(c.trips, route.dir, f.date);
        await saveDay(env.DB, route.dir, f.date, trips, runId, fetchedAt);
        seen[seenKey] = fetchedAt;
        result.trips_saved += trips.length;
      }
    }
    await saveSeen(env.DB, seen, dates[0]);
    if (result.missing.length === dates.length) {
      result.ok = false;
      result.errors.push(await diagnoseMissing(dates, files[0]));
    } else if (result.missing.length) {
      result.warnings.push(`Chưa có file cho ${result.missing.length} ngày: ${result.missing.join(', ')}`);
    }
    if (stale.length) result.warnings.push(`Dữ liệu VPS cũ hơn lịch lấy: ${stale.slice(0, 4).join(', ')}${stale.length > 4 ? '…' : ''}`);
  } catch (err) {
    result.ok = false;
    result.errors.push(String(err?.message || err));
    log('error', 'Cập nhật lỗi', { error: String(err?.stack || err) });
  } finally {
    await saveRun(env.DB, result);
    await releaseLock(env.DB, runId);
  }
  log(result.ok ? 'info' : 'warn', 'Xong', { run_id: runId, trigger, files: result.files, trips: result.trips_saved, unchanged: result.unchanged, missing: result.missing.length, errors: result.errors });
  return result;
}

const serverOf = (res) => [res.headers.get('server') || 'không rõ server', res.headers.get('cf-ray') ? 'qua Cloudflare' : '']
  .filter(Boolean).join(', ');

/** Khi không thấy file nào: thử file klook_ cùng thư mục để biết thư mục có đọc được không. */
async function diagnoseMissing(dates, first) {
  const tried = `${feedUrl(dates[0])} trả HTTP 404 (${first.server})`;
  const klookUrls = dates.slice(0, 3).map((d) => feedUrl(d).replace('huephongnhabus_', 'klook_'));
  const checks = await Promise.all(klookUrls.map(async (u) => {
    try {
      const r = await fetch(`${u}?v=${Date.now()}`, { cf: { cacheTtl: 0 } });
      await r.body?.cancel();
      return `${u.split('/').pop()} HTTP ${r.status}`;
    } catch (err) { return `${u.split('/').pop()} lỗi ${String(err?.message || err)}`; }
  }));
  const anyOk = checks.some((c) => / HTTP 200$/.test(c));
  return `Không thấy file nào trên VPS: ${tried}. Cùng thư mục: ${checks.join(', ')}.`
    + (anyOk ? ' File klook_ đọc được, nên file huephongnhabus_ đang nằm ở thư mục khác thư mục nginx phục vụ (xem biến KLOOK_OUT_DIR).'
      : ' File klook_ cũng không đọc được, nên Worker không vào được thư mục này (đường dẫn hoặc server chặn).');
}

/** Tải một file ngày. Trả { status: 404 } nếu chưa có, { status: 200, data } nếu đọc được, ném lỗi nếu khác. */
async function fetchFeed(date) {
  const res = await fetch(`${feedUrl(date)}?v=${Date.now()}`, {
    headers: { accept: 'application/json', 'user-agent': 'huephongnhabus-worker' },
    cf: { cacheTtl: 0, cacheEverything: false },
  });
  if (res.status === 404) { await res.body?.cancel(); return { status: 404, server: serverOf(res) }; }
  if (!res.ok) {
    const text = (await res.text()).replace(/\s+/g, ' ').slice(0, 160);
    throw new Error(`${feedUrl(date)} trả HTTP ${res.status} (${serverOf(res)})${text ? `: ${text}` : ''}`);
  }
  let data;
  try { data = await res.json(); } catch { throw new Error('File không phải JSON hợp lệ'); }
  if (data?.version !== FEED_VERSION) throw new Error(`File khác phiên bản (version ${data?.version}), cần sửa trang cho khớp`);
  if (data.ngay !== date) throw new Error(`File ghi ngày ${data.ngay}, không khớp tên file`);
  if (!Array.isArray(data.chieu)) throw new Error('File thiếu danh sách chiều');
  return { status: 200, data };
}

const str = (v, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const time5 = (v) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : null);

/** Chuyến trong file VPS -> dòng vexere_trips. Bỏ dòng thiếu khoá, trùng khoá thì giữ dòng đầu. */
export function parseTrips(list, dir, date) {
  const out = [];
  const seen = new Set();
  for (const t of Array.isArray(list) ? list.slice(0, MAX_TRIPS_PER_DAY) : []) {
    const key = str(t?.key, 120);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const price = toInt(t.gia);
    const orig = toInt(t.gia_goc);
    const seats = toInt(t.con_cho);
    const groups = t.hang_ghe && typeof t.hang_ghe === 'object' ? t.hang_ghe : null;
    out.push({
      direction: dir,
      travel_date: date,
      trip_key: key,
      company_id: toInt(t.nha_xe_id),
      company_name: str(t.nha_xe),
      route_id: toInt(t.tuyen_id),
      route_name: str(t.tuyen),
      dep_time: time5(t.gio_di),
      arr_time: time5(t.gio_den),
      vehicle_type: str(t.loai_xe),
      price: price && price > 0 ? price : null,
      price_original: orig && orig > 0 && orig !== price ? orig : null,
      available_seats: seats,
      total_seats: toInt(t.tong_cho),
      status: t.goi_dat_ve ? 'calling' : seats === 0 ? 'full' : 'available',
      pickup_name: str(t.diem_don),
      dropoff_name: str(t.diem_tra),
      extra: JSON.stringify({ hang_ghe: groups, gio_xuat_ben: time5(t.gio_xuat_ben), ngay_di: str(t.ngay_di, 10) }).slice(0, 2000),
    });
  }
  return out;
}

async function saveDay(db, dir, date, trips, runId, fetchedAt) {
  const at = new Date((fetchedAt || Date.now() / 1000) * 1000).toISOString();
  const upsert = db.prepare(`INSERT INTO vexere_trips (direction, travel_date, trip_key, company_id, company_name, route_id, route_name,
      dep_time, arr_time, vehicle_type, price, price_original, available_seats, total_seats, status, run_id, updated_at,
      pickup_name, dropoff_name, extra)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)
    ON CONFLICT (direction, travel_date, trip_key) DO UPDATE SET company_id = excluded.company_id, company_name = excluded.company_name,
      route_id = excluded.route_id, route_name = excluded.route_name, dep_time = excluded.dep_time, arr_time = excluded.arr_time,
      vehicle_type = excluded.vehicle_type, price = excluded.price, price_original = excluded.price_original,
      available_seats = excluded.available_seats, total_seats = excluded.total_seats, status = excluded.status,
      run_id = excluded.run_id, updated_at = excluded.updated_at, pickup_name = excluded.pickup_name,
      dropoff_name = excluded.dropoff_name, extra = excluded.extra`);
  const stmts = trips.map((t) => upsert.bind(t.direction, t.travel_date, t.trip_key, t.company_id, t.company_name, t.route_id, t.route_name,
    t.dep_time, t.arr_time, t.vehicle_type, t.price, t.price_original, t.available_seats, t.total_seats, t.status, runId, at,
    t.pickup_name, t.dropoff_name, t.extra));
  // Chuyến không còn trong file (huỷ, ẩn) thì xoá.
  stmts.push(db.prepare('DELETE FROM vexere_trips WHERE direction = ? AND travel_date = ? AND run_id != ?').bind(dir, date, runId));
  await db.batch(stmts);
}

async function loadSeen(db) {
  const row = await db.prepare("SELECT value FROM vexere_meta WHERE key = 'feed_seen'").first();
  try { return JSON.parse(row?.value || '{}') || {}; } catch { return {}; }
}

async function saveSeen(db, seen, today) {
  const kept = Object.fromEntries(Object.entries(seen).filter(([k]) => k.split('|')[1] >= today));
  const now = new Date().toISOString();
  await db.prepare(`INSERT INTO vexere_meta (key, value, updated_at) VALUES ('feed_seen', ?, ?)
      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).bind(JSON.stringify(kept), now).run();
}

async function saveRun(db, r) {
  try {
    const summary = r.ok || r.files ? `${r.files} file, ${r.unchanged} chiều chưa đổi` : '';
    const msg = [...r.errors, ...r.warnings, summary].filter(Boolean).join(' | ').slice(0, 2000) || null;
    await db.batch([
      db.prepare(`INSERT INTO vexere_runs (run_id, trigger, started_at, finished_at, ok, trips_saved, requests, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(r.run_id, r.trigger, r.run_id, new Date().toISOString(), r.ok ? 1 : 0, r.trips_saved, r.requests, msg),
      db.prepare('DELETE FROM vexere_runs WHERE id NOT IN (SELECT id FROM vexere_runs ORDER BY id DESC LIMIT 200)'),
    ]);
  } catch (err) {
    log('error', 'Không ghi được nhật ký', { error: String(err) });
  }
}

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
const howRan = (t) => ({ cron: 'tự động', tay: 'bấm tay' }[t] || t || '–');
// Chuyến của một chiều, một ngày. Ngày sau ngày xa nhất đã có dữ liệu (ngoài 15 ngày VPS lấy) thì
// dùng chuyến của ngày xa nhất đó, đổi sang ngày được hỏi: cùng giờ, nhà xe, giá; ghế coi như không rõ
// (available_seats null) và mỗi chuyến có estimated: true, from_date = ngày lấy dữ liệu.
// Ngày trong khoảng đã có mà không có chuyến (file thiếu, ngày đã qua) thì trả rỗng, không chép.
// Vexere có khi trả một chuyến thành nhiều dòng chỉ khác điểm đón (vd "Bến Xe Nguyễn Hoàng" và "Văn Phòng Huế Nguyễn Hoàng").
// Gộp các dòng cùng nhà xe, giờ đi, giờ đến, loại xe, giá, số ghế, trạng thái, điểm trả thành một dòng; điểm đón ghép bằng " / ".
function mergeDuplicates(rows) {
  const byKey = new Map();
  const out = [];
  for (const t of rows) {
    const k = [t.company_id || t.company_name, t.dep_time, t.arr_time, t.vehicle_type, t.price, t.price_original,
      t.available_seats, t.total_seats, t.status, t.dropoff_name].join('|');
    const first = byKey.get(k);
    if (!first) { const copy = { ...t }; byKey.set(k, copy); out.push(copy); continue; }
    const names = String(first.pickup_name || '').split(' / ').filter(Boolean);
    if (t.pickup_name && !names.includes(t.pickup_name)) first.pickup_name = [...names, t.pickup_name].join(' / ');
  }
  return out;
}

export async function getVexereTrips(db, dir, date) {
  const rows = mergeDuplicates((await db.prepare('SELECT * FROM vexere_trips WHERE direction = ? AND travel_date = ? ORDER BY dep_time, company_name, trip_key')
    .bind(dir, date).all()).results);
  if (rows.length) return { date, from_date: date, estimated: false, trips: rows.map((t) => ({ ...t, estimated: false, from_date: date })) };
  const newest = (await db.prepare('SELECT MAX(travel_date) AS d FROM vexere_trips WHERE direction = ?').bind(dir).first())?.d;
  if (!newest || date <= newest) return { date, from_date: null, estimated: false, trips: [] };
  const src = mergeDuplicates((await db.prepare('SELECT * FROM vexere_trips WHERE direction = ? AND travel_date = ? ORDER BY dep_time, company_name, trip_key')
    .bind(dir, newest).all()).results);
  return {
    date, from_date: newest, estimated: true,
    trips: src.map((t) => ({
      ...t, travel_date: date, from_date: newest, estimated: true, available_seats: null,
      status: t.status === 'calling' ? 'calling' : 'available',
    })),
  };
}

const money = (n, rate) => (n ? formatPrice(toUsd(n, rate), 'en') : '–');
const seatText = (t) => (t.status === 'calling' ? 'Gọi đặt vé' : t.estimated ? 'Chưa rõ' : t.status === 'full' ? 'Hết chỗ' : `${t.available_seats ?? 'chưa rõ'}${t.total_seats ? ` / ${t.total_seats}` : ''}`);

// opts: base (địa chỉ trang), dirs (các chiều hiện), frame (hàm dựng khung trang), active (mục menu).
// Mặc định: /admin/vexere/, chỉ chiều trang thật. Quản trị trang đang phát triển (/dangphattrien/admin/vexere/) hiện mọi chiều.
export const PUBLIC_DIRECTIONS = DIRECTIONS.filter((d) => !DEV_IDS.has(d.routeId));
export async function vexereAdmin(env, url, opts = {}) {
  const { base = '/admin/vexere', dirs: DIRS = PUBLIC_DIRECTIONS, frame = layout, active = 'vexere' } = opts;
  const db = env.DB;
  const days = vnDates(DAYS);
  const asked = url.searchParams.get('date') || '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked >= days[0] && asked <= '2100-12-31' ? asked : days[0];
  const dir = DIRS.find((d) => d.dir === url.searchParams.get('dir')) || DIRS[0];
  const [runs, perDay] = await db.batch([
    db.prepare('SELECT * FROM vexere_runs ORDER BY id DESC LIMIT 10'),
    db.prepare('SELECT direction, travel_date, COUNT(*) AS n, SUM(status = \'full\') AS full, MAX(updated_at) AS at FROM vexere_trips GROUP BY direction, travel_date'),
  ]);
  const view = await getVexereTrips(db, dir.dir, date);
  const rate = await usdRate(env);
  const trips = { results: view.trips };
  const later = new Date(Date.parse(days[days.length - 1]) + 30 * 86400000).toISOString().slice(0, 10);
  const count = (d, day) => perDay.results.find((r) => r.direction === d && r.travel_date === day);
  const last = runs.results[0];
  const msg = url.searchParams.get('msg');
  const flash = msg === 'ran' && last?.ok ? `Đã cập nhật: lưu ${last.trips_saved} chuyến từ VPS.` : '';
  const error = msg === 'ran' && last && !last.ok ? `Lần cập nhật vừa rồi có lỗi: ${last.message || 'không rõ'}` : (msg === 'busy' ? 'Một lần cập nhật khác đang chạy. Thử lại sau vài phút.' : '');

  const body = `<h1>Chuyến từ Vexere</h1>
<p class="muted">Job trên VPS chạy 2 tiếng một lần, lấy lại chiều nào đã tới hạn (tuyến Huế ⇄ Phong Nha: 3 ngày gần 6 tiếng, 4 ngày sau 12 tiếng, 8 ngày xa 24 tiếng; tuyến khác gấp đôi), tối đa 30 lượt gọi Vexere mỗi lần, ghi mỗi ngày một file. Trang đọc các file đó mỗi giờ, ${DAYS} ngày tới, mọi chiều. Trang khách hiện các chuyến này theo ngày khách chọn (chuyến hết chỗ và nhà xe đã tắt thì ẩn); ngày nào chiều nào chưa có chuyến Vexere thì trang khách dùng lịch chạy ở mục Chuyến xe.</p>
<div class="card"><div class="row" style="justify-content:space-between">
<div>${last ? `Lần gần nhất: <b>${esc(vnTime(last.started_at))}</b> (${esc(howRan(last.trigger))}) · ${last.ok ? '<span class="badge">ổn</span>' : '<span class="badge off" style="color:#b91c1c">lỗi</span>'} · lưu ${last.trips_saved} chuyến` : 'Chưa chạy lần nào.'}</div>
<form class="inline" method="post" action="${base}/cap-nhat" onsubmit="this.querySelector('button').disabled=true;this.querySelector('button').textContent='Đang đọc file từ VPS...'"><button class="btn btn-p">Cập nhật ngay</button></form>
</div>${last?.message ? `<p class="hint" style="margin:10px 0 0">${esc(last.message)}</p>` : ''}</div>

${DIRS.length <= 3 ? `<h2>Số chuyến theo ngày</h2>
<div class="scroll"><table><tr><th>Ngày</th>${DIRS.map((d) => `<th>${esc(d.label)}</th>`).join('')}<th>VPS lấy lúc</th></tr>
${days.map((day) => {
    const cells = DIRS.map((d) => { const c = count(d.dir, day); const on = d.dir === dir.dir && day === date;
      return `<td${on ? ' style="background:#e6f4f2"' : ''}><a href="${base}/?dir=${d.dir}&date=${day}#chuyen"${on ? ' style="font-weight:700"' : ''}>${c ? `${c.n} chuyến${c.full ? ` (${c.full} hết chỗ)` : ''}` : '–'}</a></td>`; }).join('');
    const at = DIRS.map((d) => count(d.dir, day)?.at).filter(Boolean).sort()[0];
    return `<tr><td>${esc(day)}</td>${cells}<td class="hint">${esc(at ? vnTime(at) : '–')}</td></tr>`;
  }).join('')}
</table></div>

` : `<h2>Số chuyến theo ngày</h2>
<p class="hint">Mỗi ô: số chuyến (số chuyến hết chỗ trong ngoặc). Bấm ô để xem chuyến. Dòng "–" cả hàng: VPS chưa lấy hoặc Vexere không có chuyến chiều đó.</p>
<div class="scroll"><table><tr><th>Chiều</th>${days.map((day) => `<th>${esc(day.slice(8, 10))}/${esc(day.slice(5, 7))}</th>`).join('')}</tr>
${DIRS.map((d) => `<tr><td style="white-space:nowrap">${esc(d.label)}</td>${days.map((day) => {
    const c = count(d.dir, day); const on = d.dir === dir.dir && day === date;
    return `<td${on ? ' style="background:#e6f4f2"' : ''}><a href="${base}/?dir=${d.dir}&date=${day}#chuyen" title="${esc(c?.at ? `VPS lấy lúc ${vnTime(c.at)}` : '')}"${on ? ' style="font-weight:700"' : ''}>${c ? `${c.n}${c.full ? ` (${c.full})` : ''}` : '–'}</a></td>`;
  }).join('')}</tr>`).join('')}
</table></div>

`}<h2 id="chuyen">Chuyến ${esc(dir.label)} · ${esc(date)} (${trips.results.length})</h2>
${view.estimated ? `<p class="hint">Ngày này ngoài ${DAYS} ngày VPS lấy, nên dùng chuyến của ngày ${esc(view.from_date)} (cùng giờ, nhà xe, giá; ghế chưa rõ).</p>` : ''}
<form class="inline" method="get" action="${base}/#chuyen"><select name="dir">${DIRS.map((d) => `<option value="${d.dir}"${d.dir === dir.dir ? ' selected' : ''}>${esc(d.label)}</option>`).join('')}</select><input type="date" name="date" value="${esc(date)}" min="${days[0]}"> <button class="btn">Xem ngày</button> <a class="hint" href="${base}/?dir=${dir.dir}&date=${later}#chuyen">thử một ngày sau ${DAYS} ngày</a></form>
<div class="scroll"><table><tr><th>Giờ đi</th><th>Nhà xe</th><th>Đón / trả</th><th>Loại xe</th><th>Giá</th><th>Ghế còn</th></tr>
${trips.results.length ? trips.results.map((t) => `<tr class="${t.status === 'available' ? '' : 'off'}"><td><b>${esc(t.dep_time || '–')}</b>${t.arr_time ? ` → ${esc(t.arr_time)}` : ''}</td>
<td>${esc(t.company_name || '–')}<div class="hint">${esc(t.route_name || '')}</div></td>
<td class="hint">${esc(t.pickup_name || '–')}<br>${esc(t.dropoff_name || '–')}</td><td>${esc(t.vehicle_type || '–')}</td>
<td>${esc(money(t.price, rate))}${t.price_original ? `<div class="hint"><s>${esc(money(t.price_original, rate))}</s></div>` : ''}</td>
<td>${esc(seatText(t))}</td></tr>`).join('')
    : '<tr><td colspan="6" class="muted">Chưa có chuyến nào cho ngày này.</td></tr>'}
</table></div>

<h2>Kiểm tra</h2>
<div class="card"><p>File của ngày này trên VPS: <a href="${esc(feedUrl(date))}" target="_blank" rel="noopener">${esc(feedUrl(date).split('/').pop())}</a></p>
<p>Xem trang đọc file đó ra sao (kèm một chuyến gốc của Vexere nếu là file hôm nay): <a href="${base}/thu?date=${date}" target="_blank" rel="noopener">mở bản kiểm tra ${esc(date)}</a></p></div>

<h2>10 lần chạy gần nhất</h2>
<div class="scroll"><table><tr><th>Lúc</th><th>Cách</th><th>Kết quả</th><th>Chuyến lưu</th><th>Ghi chú</th></tr>
${runs.results.map((r) => `<tr><td>${esc(vnTime(r.started_at))}</td><td>${esc(howRan(r.trigger))}</td><td>${r.ok ? 'ổn' : '<b style="color:#b91c1c">lỗi</b>'}</td><td>${r.trips_saved}</td><td class="hint">${esc(r.message || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Chưa có.</td></tr>'}
</table></div>`;
  return html(frame('Chuyến Vexere', body, { active, flash, error }));
}

export async function vexereRunNow(env, base = '/admin/vexere') {
  const r = await runVexereUpdate(env, 'tay', { force: true });
  if (!r.ok && r.errors.length === 1 && /đang chạy/.test(r.errors[0])) return redirect(`${base}/?msg=busy`);
  return redirect(`${base}/?msg=ran`);
}

// Đọc một file ngày trên VPS, trả thông tin file, vài chuyến đã đọc và chuyến gốc mẫu (nếu có), để kiểm tra.
export async function vexereProbe(env, url) {
  const days = vnDates(DAYS);
  const date = days.includes(url.searchParams.get('date')) ? url.searchParams.get('date') : days[0];
  let out;
  try {
    const f = await fetchFeed(date);
    if (f.status === 404) {
      out = { ok: false, url: feedUrl(date), error: 'Chưa có file này trên VPS (404)' };
    } else {
      out = {
        ok: true, url: feedUrl(date), generated_at_vn: f.data.generated_at_vn, errors: f.data.errors,
        chieu: f.data.chieu.map((c) => ({ dir: c.dir, fetched_at: c.fetched_at, raw_count: c.raw_count, trips: Array.isArray(c.trips) ? c.trips.length : 0 })),
        parsed: DIRECTIONS.flatMap((d) => parseTrips(f.data.chieu.find((c) => c?.dir === d.dir)?.trips, d.dir, date).slice(0, 2)),
        file_sample: f.data.chieu.map((c) => (Array.isArray(c.trips) ? c.trips[0] : null)).filter(Boolean),
        mau_goc: f.data.mau_goc,
      };
    }
  } catch (err) {
    out = { ok: false, url: feedUrl(date), error: String(err?.message || err) };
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

function toInt(v) {
  if (v == null || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}
