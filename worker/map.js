// Bản đồ điểm đón, trả (trang /map/, src/views/Map.astro) và hai trang quản trị:
// - GET /api/map?route=&date=&lang= : điểm đón (hoặc trả) của các chuyến một chiều trong một ngày, giá thấp nhất mỗi điểm
// - /dangphattrien/admin/ban-do/   : khoá Mapbox (dán vào, lưu D1, hiện che bớt), mức phóng to chuyển ảnh vệ tinh, nút Kiểm tra
// - /dangphattrien/admin/diem-don/ : đặt ghim cho từng điểm đón, trả (bảng stop_points, migration 0031)
// Không có khoá Mapbox (hoặc khoá lỗi) thì trang khách dùng MapLibre + OpenFreeMap (miễn phí, không cần khoá, không có ảnh vệ tinh).
// Không dùng dịch vụ tìm toạ độ trả phí: quản trị tự đặt ghim, kéo ghim, dán link Google Maps hoặc "vĩ độ, kinh độ".
import site from '../src/data/site.json';
import { esc } from '../src/shared/render.js';
import { placeName, placeLabel } from '../src/shared/places.js';
import { stopKey, splitStops, CITY_CENTER, inArea, coordsFrom } from '../src/shared/stops.js';
import { pageUrl, CODES } from '../src/i18n/langs.js';
import { cityName, formatPrice } from '../src/i18n/ui.js';
import { loadLive } from './live.js';
import { scheduleFor, pickDate, mainIds, ROUTE_DIR, vnToday, apiPart } from './schedule.js';
import { hueSide } from '../src/i18n/ui.js';
import { bookableOnline } from '../src/shared/booking-window.js';
import { html, layout, redirect } from './admin.js';

const SAT_DEFAULT = 15;
// Các trang quản trị này nằm ở quản trị riêng của trang đang phát triển (worker/dev-admin.js), cùng mật khẩu với /admin/
export const BASE = '/dangphattrien/admin';
export const DEV_NAV = [[`${BASE}/`, 'Tổng quan', 'home'], [`${BASE}/ban-do/`, 'Bản đồ', 'map'], [`${BASE}/diem-don/`, 'Điểm đón trả', 'stops'],
  [`${BASE}/vexere/`, 'Chuyến Vexere (mọi chiều)', 'vexere'], ['/dangphattrien/vi/', 'Xem trang thử ↗', 'view'], ['/admin/', 'Quản trị trang thật', 'live']];
export const devLayout = (title, body, o = {}) => layout(title, body, { ...o, nav: DEV_NAV, brand: 'Quản trị · đang phát triển', home: `${BASE}/` });
const satZoomOf = (v) => { const n = Number.parseInt(v, 10); return n >= 10 && n <= 19 ? n : SAT_DEFAULT; };

async function loadPoints(db) {
  try {
    const rows = (await db.prepare('SELECT key, city, name, lat, lon FROM stop_points').all()).results;
    return new Map(rows.map((r) => [r.key, r]));
  } catch { return new Map(); } // bảng chưa có (chưa chạy migration 0031)
}

// ───────────── API cho trang khách ─────────────

export async function mapApi(url, env) {
  const lang = CODES.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en';
  const date = pickDate(url.searchParams.get('date'));
  const live = await loadLive(env.DB);
  const asked = url.searchParams.get('route');
  const R = live.allRoutes; // cả tuyến đang phát triển (trang /dangphattrien/)
  const routeId = R.has(asked) ? asked : mainIds(live)[0] || [...R.keys()][0];
  const route = R.get(routeId);
  const [sched, points] = await Promise.all([scheduleFor(env.DB, live, date, lang, [routeId]), loadPoints(env.DB)]);
  const s = sched.get(routeId);
  const isPublic = live.routes.has(routeId);
  const page = isPublic ? site.url + pageUrl('route', lang, routeId) : null;
  const stops = { pick: new Map(), drop: new Map() };
  for (const t of s.upcoming) {
    const trip = {
      id: t.id, dep: t.departure, arr: t.arrival || null, approx: !!t.arrivalApprox, nextDay: !!t.arrivesNextDay,
      operator: t.operatorName, busType: t.busTypeName || '', price: t.price || null, priceText: t.price ? formatPrice(t.price, lang) : '',
      seats: t.seatsLeft ?? null, bookable: bookableOnline(date, t.departure),
      // Tuyến trang thật: mở trang tuyến, tự mở hộp đặt chỗ. Tuyến đang phát triển chưa có trang: nhắn tin đặt chỗ
      book: isPublic ? `${pageUrl('route', lang, routeId)}?date=${date}&trip=${encodeURIComponent(t.id)}#trips` : pageUrl('contact', lang),
    };
    for (const side of ['pick', 'drop']) {
      const city = side === 'pick' ? route.from_city : route.to_city;
      for (const nameVi of splitStops(side === 'pick' ? t.pickupVi : t.dropoffVi)) {
        const key = stopKey(city, nameVi);
        let st = stops[side].get(key);
        if (!st) {
          const p = points.get(key);
          st = { key, city, name: placeName(nameVi, lang), lat: p?.lat ?? null, lon: p?.lon ?? null, trips: [] };
          stops[side].set(key, st);
        }
        st.trips.push(trip);
      }
    }
  }
  const out = (m) => [...m.values()].map((st) => {
    const prices = st.trips.map((x) => x.price).filter(Boolean);
    const min = prices.length ? Math.min(...prices) : null;
    return { ...st, minPrice: min, minText: min ? formatPrice(min, lang) : '' };
  }).sort((a, b) => b.trips.length - a.trips.length);
  const cityOf = (id, vi) => ({ id, name: cityName(id, vi, lang), center: CITY_CENTER[id] || null });
  return Response.json({
    ok: true, date, routeId, page, source: s.source, estimated: s.estimated,
    from: cityOf(route.from_city, route.from_name), to: cityOf(route.to_city, route.to_name),
    stops: { pick: out(stops.pick), drop: out(stops.drop) },
    map: { token: live.settings.map_token || '', satZoom: satZoomOf(live.settings.map_sat_zoom) },
  }, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

/** GET /api/dev/trips?route=&date=&lang= : chuyến một chiều (cả tuyến đang phát triển) cho trang /dangphattrien/. */
export async function devTripsApi(url, env) {
  const lang = CODES.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en';
  const date = pickDate(url.searchParams.get('date'));
  const live = await loadLive(env.DB);
  const id = url.searchParams.get('route');
  const r = live.allRoutes.get(id);
  if (!r) return Response.json({ ok: false, error: 'bad_route' }, { status: 400 });
  const s = (await scheduleFor(env.DB, live, date, lang, [id])).get(id);
  return Response.json({ ok: true, date, route: id, public: live.routes.has(id), routeUrl: live.routes.has(id) ? pageUrl('route', lang, id) : null,
    ...apiPart(s, lang, hueSide(r.from_city, r.to_city), 0) }, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

// ───────────── Quản trị: khoá Mapbox ─────────────

const masked = (t) => (t ? `${t.slice(0, 8)}…${t.slice(-4)}` : '');

async function getSettings(db) {
  const rows = (await db.prepare("SELECT key, value FROM settings WHERE key IN ('map_token', 'map_sat_zoom')").all()).results;
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
const putSetting = (db, key, value) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(key, value);

export async function mapSettingsPage(env, url) {
  const set = await getSettings(env.DB);
  const token = set.map_token || '';
  const msg = { saved: 'Đã lưu.', cleared: 'Đã xoá khoá. Trang khách dùng bản đồ OpenFreeMap.', bad: 'Chưa lưu: khoá Mapbox công khai bắt đầu bằng "pk.". Không dán khoá bí mật "sk.".' }[url.searchParams.get('msg')] || '';
  const body = `<h1>Bản đồ</h1>
<p class="muted">Bản đồ đang thử ở trang <a href="/dangphattrien/vi/" target="_blank" rel="noopener">/dangphattrien/vi/</a> (tiếng Anh <a href="/dangphattrien/" target="_blank" rel="noopener">/dangphattrien/</a>, chưa công khai, không vào Google) hiện điểm đón, trả của từng chiều. Có khoá Mapbox thì dùng bản đồ Mapbox, phóng to tới mức bên dưới thì chuyển ảnh vệ tinh; không có khoá hoặc khoá lỗi thì dùng bản đồ OpenFreeMap miễn phí (không có ảnh vệ tinh). Đặt vị trí từng điểm ở <a href="${BASE}/diem-don/">Điểm đón trả</a>.</p>
<div class="card"><form class="f" method="post" action="${BASE}/ban-do">
<label>Khoá Mapbox (public token, bắt đầu bằng pk.)<input name="token" id="tok" autocomplete="off" spellcheck="false" placeholder="${token ? `Đang dùng ${esc(masked(token))}. Để trống là giữ khoá này.` : 'pk.eyJ...'}">
<span class="hint">Tạo ở account.mapbox.com › Tokens. Nên giới hạn khoá theo địa chỉ trang (URL restrictions: ${esc(site.url)}/*) vì khoá này nằm trong trang khách. Khoá chỉ dán ở đây, không gửi qua tin nhắn.</span></label>
<label>Phóng to tới mức này thì chuyển ảnh vệ tinh (10-19)<input name="sat_zoom" type="number" min="10" max="19" value="${satZoomOf(set.map_sat_zoom)}" inputmode="numeric"></label>
<div class="row"><button class="btn btn-p">Lưu</button> <button class="btn" type="button" id="test">Kiểm tra khoá</button>${token ? ' <button class="btn btn-d" name="clear" value="1" onclick="return confirm(\'Xoá khoá Mapbox?\')">Xoá khoá</button>' : ''}</div>
<p class="hint" id="testout"></p>
</form></div>
<script>
(() => {
  const saved = ${JSON.stringify(token)};
  const out = document.getElementById('testout');
  document.getElementById('test').addEventListener('click', async () => {
    const t = document.getElementById('tok').value.trim() || saved;
    if (!t) { out.textContent = 'Chưa có khoá để kiểm tra.'; return; }
    out.textContent = 'Đang kiểm tra...';
    try {
      const r = await fetch('https://api.mapbox.com/styles/v1/mapbox/streets-v12?access_token=' + encodeURIComponent(t));
      const why = { 401: 'khoá sai hoặc đã bị xoá', 403: 'khoá bị giới hạn địa chỉ trang, chưa cho phép trang này' }[r.status];
      out.textContent = r.ok ? 'Khoá dùng được.' : 'Mapbox báo lỗi HTTP ' + r.status + (why ? ' (' + why + ')' : '') + '.';
    } catch (e) { out.textContent = 'Không gọi được Mapbox: ' + e.message; }
  });
})();
</script>`;
  return html(devLayout('Bản đồ', body, { active: 'map', flash: url.searchParams.get('msg') === 'bad' ? '' : msg, error: url.searchParams.get('msg') === 'bad' ? msg : '' }));
}

export async function saveMapSettings(env, form) {
  const db = env.DB;
  if (form.get('clear')) {
    await db.prepare("DELETE FROM settings WHERE key = 'map_token'").run();
    return redirect(BASE + '/ban-do/?msg=cleared');
  }
  const token = String(form.get('token') || '').trim();
  if (token && !/^pk\.[A-Za-z0-9._-]{20,}$/.test(token)) return redirect(BASE + '/ban-do/?msg=bad');
  const stmts = [putSetting(db, 'map_sat_zoom', String(satZoomOf(form.get('sat_zoom'))))];
  if (token) stmts.push(putSetting(db, 'map_token', token));
  await db.batch(stmts);
  return redirect(BASE + '/ban-do/?msg=saved');
}

// ───────────── Quản trị: điểm đón, trả ─────────────

// Tính lúc dùng (không lúc nạp file) vì map.js, admin.js, vexere.js, schedule.js nạp vòng lẫn nhau
const dirRoute = () => Object.fromEntries(Object.entries(ROUTE_DIR).map(([id, dir]) => [dir, id]));

/** Mọi điểm đón, trả trong chuyến Vexere từ hôm nay, kèm số chuyến và vị trí đã đặt (nếu có). */
async function seenStops(db) {
  const [rows, routes, points] = await Promise.all([
    db.prepare(`SELECT direction, company_name, pickup_name, dropoff_name, COUNT(*) AS n FROM vexere_trips
      WHERE travel_date >= ? GROUP BY direction, company_name, pickup_name, dropoff_name`).bind(vnToday()).all(),
    db.prepare('SELECT id, from_city, to_city FROM routes').all(),
    loadPoints(db),
  ]);
  const rmap = new Map(routes.results.map((r) => [r.id, r]));
  const DIR_ROUTE = dirRoute();
  const stops = new Map();
  const add = (city, nameVi, n, side) => {
    const key = stopKey(city, nameVi);
    const st = stops.get(key) || { key, city, name: nameVi, n: 0, sides: new Set(), point: points.get(key) || null };
    st.n += n; st.sides.add(side);
    stops.set(key, st);
  };
  for (const r of rows.results) {
    const route = rmap.get(DIR_ROUTE[r.direction]);
    if (!route) continue;
    for (const nm of splitStops(r.pickup_name)) add(route.from_city, placeLabel(nm, r.company_name), r.n, 'đón');
    for (const nm of splitStops(r.dropoff_name)) add(route.to_city, placeLabel(nm, r.company_name), r.n, 'trả');
  }
  // Điểm đã đặt vị trí mà nay không còn chuyến: vẫn liệt kê để sửa, xoá
  for (const p of points.values()) if (!stops.has(p.key)) stops.set(p.key, { key: p.key, city: p.city, name: p.name, n: 0, sides: new Set(), point: p });
  return [...stops.values()];
}

const CITY_VI = { 'ninh-binh': 'Ninh Bình', 'phong-nha': 'Phong Nha', hue: 'Huế', 'da-nang': 'Đà Nẵng', 'hoi-an': 'Hội An' };

export async function stopsPage(env, url) {
  const list = await seenStops(env.DB);
  const city = CITY_VI[url.searchParams.get('city')] ? url.searchParams.get('city') : '';
  const shown = list.filter((s) => !city || s.city === city).sort((a, b) => (!!a.point - !!b.point) || b.n - a.n);
  const done = list.filter((s) => s.point).length;
  const msg = { saved: 'Đã lưu vị trí.', deleted: 'Đã xoá vị trí.', bad: 'Chưa lưu: không đọc được toạ độ, hoặc toạ độ nằm ngoài vùng Ninh Bình - Hội An.' }[url.searchParams.get('msg')] || '';
  const body = `<h1>Điểm đón, trả trên bản đồ</h1>
<p class="muted">Tên điểm lấy từ chuyến Vexere (chữ tự do, không có toạ độ). Bấm "Đặt vị trí" để ghim từng điểm: kéo ghim trên bản đồ, dán link Google Maps hoặc gõ "vĩ độ, kinh độ". Điểm chưa có vị trí hiện gộp ở ghim giữa thành phố trên trang khách. Đã đặt ${done}/${list.length} điểm.</p>
<div class="tabs"><a href="${BASE}/diem-don/"${!city ? ' class="on"' : ''}>Tất cả</a>${Object.entries(CITY_VI).map(([id, n]) => `<a href="${BASE}/diem-don/?city=${id}"${city === id ? ' class="on"' : ''}>${esc(n)}</a>`).join('')}</div>
<div class="scroll"><table><tr><th>Điểm</th><th>Thành phố</th><th>Chuyến (15 ngày)</th><th>Vị trí</th><th></th></tr>
${shown.map((s) => `<tr${s.n ? '' : ' class="off"'}><td>${esc(s.name)}<div class="hint">${esc([...s.sides].join(', '))}</div></td><td>${esc(CITY_VI[s.city] || s.city)}</td><td>${s.n}</td>
<td>${s.point ? `<span class="badge">đã đặt</span> <span class="hint">${s.point.lat.toFixed(5)}, ${s.point.lon.toFixed(5)}</span>` : '<span class="badge off">chưa có</span>'}</td>
<td><a class="btn" href="${BASE}/diem-don/sua?key=${encodeURIComponent(s.key)}&name=${encodeURIComponent(s.name)}">${s.point ? 'Sửa' : 'Đặt vị trí'}</a></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Chưa có điểm nào. Điểm hiện ra khi VPS đã lấy chuyến.</td></tr>'}
</table></div>`;
  return html(devLayout('Điểm đón trả', body, { active: 'stops', flash: url.searchParams.get('msg') === 'bad' ? '' : msg, error: url.searchParams.get('msg') === 'bad' ? msg : '' }));
}

export async function stopEditPage(env, url) {
  const key = String(url.searchParams.get('key') || '').slice(0, 200);
  const city = key.split('|')[0];
  if (!CITY_VI[city]) return redirect(`${BASE}/diem-don/`);
  const [points, set] = await Promise.all([loadPoints(env.DB), getSettings(env.DB)]);
  const p = points.get(key);
  const name = p?.name || String(url.searchParams.get('name') || '').slice(0, 200) || key.split('|')[1];
  const start = p ? [p.lat, p.lon] : CITY_CENTER[city];
  const token = set.map_token || '';
  const body = `<h1>Vị trí: ${esc(name)}</h1>
<p class="muted">${esc(CITY_VI[city])}. Kéo ghim đỏ tới đúng chỗ, hoặc dán link Google Maps (mở địa điểm trong Google Maps, bấm Chia sẻ, chép link), hoặc gõ "vĩ độ, kinh độ" rồi bấm Lưu.</p>
<div id="map" style="height:min(60vh,460px);border-radius:12px;border:1px solid #e3e8e7;margin-bottom:12px"></div>
<form class="f card" method="post" action="${BASE}/diem-don/luu">
<input type="hidden" name="key" value="${esc(key)}"><input type="hidden" name="name" value="${esc(name)}">
<label>Link Google Maps hoặc "vĩ độ, kinh độ"<input name="where" id="where" value="${esc(`${start[0].toFixed(6)}, ${start[1].toFixed(6)}`)}" autocomplete="off"><span class="hint" id="whereout"></span></label>
<div class="row"><button class="btn btn-p">Lưu</button> <a class="btn" href="${BASE}/diem-don/?city=${esc(city)}">Quay lại</a></div>
</form>
${p ? `<form method="post" action="${BASE}/diem-don/xoa" onsubmit="return confirm('Xoá vị trí điểm này?')"><input type="hidden" name="key" value="${esc(key)}"><button class="btn btn-d">Xoá vị trí</button></form>` : ''}
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<script>
(() => {
  const token = ${JSON.stringify(token)};
  const start = ${JSON.stringify([start[1], start[0]])};
  const where = document.getElementById('where'), out = document.getElementById('whereout');
  const style = token ? { version: 8, sources: { s: { type: 'raster', tiles: ['https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/256/{z}/{x}/{y}@2x?access_token=' + token], tileSize: 256 } }, layers: [{ id: 's', type: 'raster', source: 's' }] }
    : 'https://tiles.openfreemap.org/styles/liberty';
  const map = new maplibregl.Map({ container: 'map', style, center: start, zoom: ${p ? 17 : 13} });
  map.addControl(new maplibregl.NavigationControl());
  const pin = new maplibregl.Marker({ color: '#dc2626', draggable: true }).setLngLat(start).addTo(map);
  const put = (lng, lat) => { where.value = lat.toFixed(6) + ', ' + lng.toFixed(6); out.textContent = ''; };
  pin.on('dragend', () => { const l = pin.getLngLat(); put(l.lng, l.lat); });
  map.on('click', (e) => { pin.setLngLat(e.lngLat); put(e.lngLat.lng, e.lngLat.lat); });
  const read = (s) => {
    s = decodeURIComponent(s || '').trim();
    for (const re of [/!3d(-?\\d+\\.\\d+)!4d(-?\\d+\\.\\d+)/, /@(-?\\d+\\.\\d+),(-?\\d+\\.\\d+)/, /[?&](?:q|query|ll|destination|center)=(-?\\d+\\.\\d+),\\s*(-?\\d+\\.\\d+)/, /^(-?\\d+\\.\\d+)\\s*,\\s*(-?\\d+\\.\\d+)$/]) {
      const m = s.match(re); if (m) return [Number(m[1]), Number(m[2])];
    }
    return null;
  };
  where.addEventListener('change', async () => {
    let c = read(where.value);
    if (!c && /^https:\\/\\/(maps\\.app\\.goo\\.gl|goo\\.gl)\\//.test(where.value.trim())) {
      out.textContent = 'Đang mở link rút gọn...';
      try { const r = await fetch('${BASE}/diem-don/mo-link?u=' + encodeURIComponent(where.value.trim())); const j = await r.json(); c = j.coords; } catch {}
    }
    if (!c) { out.textContent = 'Không đọc được toạ độ trong link này.'; return; }
    pin.setLngLat([c[1], c[0]]); map.flyTo({ center: [c[1], c[0]], zoom: 17 }); put(c[1], c[0]);
  });
})();
</script>`;
  return html(devLayout('Điểm đón trả', body, { active: 'stops' }));
}

/** Mở link rút gọn Google Maps (maps.app.goo.gl) để lấy toạ độ trong địa chỉ thật. Chỉ nhận đúng hai tên miền đó. */
export async function resolveMapsLink(url) {
  const u = String(url.searchParams.get('u') || '');
  if (!/^https:\/\/(maps\.app\.goo\.gl|goo\.gl)\/[A-Za-z0-9/_-]+$/.test(u)) return Response.json({ coords: null });
  let next = u;
  for (let i = 0; i < 4; i++) {
    const r = await fetch(next, { redirect: 'manual' });
    const loc = r.headers.get('location');
    await r.body?.cancel();
    if (!loc) break;
    next = new URL(loc, next).href;
    const c = coordsFrom(next);
    if (c) return Response.json({ coords: c });
  }
  return Response.json({ coords: coordsFrom(next) });
}

export async function saveStop(env, form) {
  const key = String(form.get('key') || '').slice(0, 200);
  const city = key.split('|')[0];
  const name = String(form.get('name') || '').trim().slice(0, 200);
  const c = coordsFrom(form.get('where'));
  if (!CITY_VI[city] || !name) return redirect(`${BASE}/diem-don/`);
  if (!c || !inArea(c[0], c[1])) return redirect(`${BASE}/diem-don/?city=${city}&msg=bad`);
  await env.DB.prepare(`INSERT INTO stop_points (key, city, name, lat, lon, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT (key) DO UPDATE SET name = excluded.name, lat = excluded.lat, lon = excluded.lon, updated_at = excluded.updated_at`)
    .bind(key, city, name, c[0], c[1]).run();
  return redirect(`${BASE}/diem-don/?city=${city}&msg=saved`);
}

export async function deleteStop(env, form) {
  const key = String(form.get('key') || '').slice(0, 200);
  await env.DB.prepare('DELETE FROM stop_points WHERE key = ?').bind(key).run();
  return redirect(`${BASE}/diem-don/?city=${encodeURIComponent(key.split('|')[0])}&msg=deleted`);
}
