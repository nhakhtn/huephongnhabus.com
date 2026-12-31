// Quản trị riêng của trang đang phát triển: /dangphattrien/admin/ (Minh Trí, 31/12/2026).
// Cùng mật khẩu ADMIN_PASSWORD với /admin/, nhưng đăng nhập riêng (cookie chỉ cho đường dẫn /dangphattrien/admin).
// Ở đây: khoá Mapbox, ghim điểm đón trả, chuyến Vexere của mọi chiều (cả tuyến mới). Quản trị trang thật /admin/ giữ như cũ.
import { html, redirect, loginPage } from './admin.js';
import { isLoggedIn, sessionCookie, clearCookie, clientIp, tooManyFails, checkPassword, recordFail, clearFails, sameOrigin } from './auth.js';
import { BASE, devLayout, mapSettingsPage, saveMapSettings, stopsPage, stopEditPage, saveStop, deleteStop, resolveMapsLink } from './map.js';
import { vexereAdmin, vexereRunNow, vexereProbe, DIRECTIONS } from './vexere.js';
import routesDev from '../src/data/routes-dev.json';
import { esc } from '../src/shared/render.js';

async function overview(env) {
  const db = env.DB;
  let pts = { n: 0 };
  try { pts = await db.prepare('SELECT COUNT(*) AS n FROM stop_points').first(); } catch { /* chưa chạy migration 0031 */ }
  const token = (await db.prepare("SELECT value FROM settings WHERE key = 'map_token'").first())?.value;
  const devDirs = new Set(DIRECTIONS.filter((d) => routesDev.some((r) => r.id === d.routeId)).map((d) => d.dir));
  const rows = (await db.prepare('SELECT direction, COUNT(*) AS n FROM vexere_trips WHERE travel_date >= date(\'now\', \'+7 hours\') GROUP BY direction').all()).results;
  const withTrips = rows.filter((r) => devDirs.has(r.direction) && r.n > 0).length;
  const body = `<h1>Trang đang phát triển</h1>
<p class="muted">Thử ở đây trước, duyệt xong mới đưa vào trang thật. Khách không thấy, Google không lưu. Trang thử: <a href="/dangphattrien/vi/" target="_blank" rel="noopener">/dangphattrien/vi/</a> · <a href="/dangphattrien/" target="_blank" rel="noopener">/dangphattrien/</a> (tiếng Anh).</p>
<div class="stats">
<a class="card stat" style="text-decoration:none;color:inherit" href="${BASE}/ban-do/"><span class="muted">Bản đồ</span><b>${token ? 'Mapbox' : 'OpenFreeMap'}</b><span class="muted">${token ? 'đã có khoá Mapbox' : 'chưa có khoá Mapbox'}</span></a>
<a class="card stat" style="text-decoration:none;color:inherit" href="${BASE}/diem-don/"><span class="muted">Điểm đón trả đã ghim</span><b>${pts?.n || 0}</b></a>
<a class="card stat" style="text-decoration:none;color:inherit" href="${BASE}/vexere/"><span class="muted">Tuyến mới có chuyến (15 ngày)</span><b>${withTrips}/${devDirs.size}</b><span class="muted">chiều</span></a>
</div>
<h2>Tuyến mới</h2>
<div class="scroll"><table><tr><th>Chiều</th><th>Quãng đường</th><th>Thời gian (ước)</th></tr>
${routesDev.map((r) => { const d = DIRECTIONS.find((x) => x.routeId === r.id); return `<tr><td><a href="${BASE}/vexere/?dir=${esc(d?.dir || '')}#chuyen">${esc(d?.label || r.id)}</a></td><td>${r.distanceKm} km</td><td>${Math.floor(r.durationMinutes / 60)}h${r.durationMinutes % 60 ? ` ${r.durationMinutes % 60}m` : ''}</td></tr>`; }).join('')}
</table></div>`;
  return html(devLayout('Tổng quan', body, { active: 'home' }));
}

export async function handleDevAdmin(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || BASE;
  const secure = url.protocol === 'https:';
  const method = request.method;
  if (path === BASE && url.pathname === BASE) return redirect(`${BASE}/`);
  if (!env.ADMIN_PASSWORD) return loginPage('', true, `${BASE}/dang-nhap`);
  if (method === 'POST' && !sameOrigin(request)) return new Response('Yêu cầu không hợp lệ', { status: 403 });

  if (path === `${BASE}/dang-nhap`) {
    if (method !== 'POST') return redirect(`${BASE}/`);
    const ip = clientIp(request);
    if (await tooManyFails(env.DB, ip)) return loginPage('Sai mật khẩu quá nhiều lần. Bạn thử lại sau 15 phút.', false, `${BASE}/dang-nhap`);
    const form = await request.formData().catch(() => new FormData());
    if (!(await checkPassword(env, form.get('password')))) {
      await recordFail(env.DB, ip);
      return loginPage('Mật khẩu không đúng.', false, `${BASE}/dang-nhap`);
    }
    await clearFails(env.DB, ip);
    return redirect(`${BASE}/`, { 'set-cookie': await sessionCookie(env, secure, BASE) });
  }
  if (!(await isLoggedIn(request, env))) return loginPage('', false, `${BASE}/dang-nhap`);
  if (path === `${BASE}/dang-xuat` && method === 'POST') return redirect(`${BASE}/`, { 'set-cookie': clearCookie(secure, BASE) });

  const form = method === 'POST' ? await request.formData().catch(() => new FormData()) : null;
  if (path === BASE) return overview(env);
  if (path === `${BASE}/ban-do`) return form ? saveMapSettings(env, form) : mapSettingsPage(env, url);
  if (path === `${BASE}/diem-don`) return stopsPage(env, url);
  if (path === `${BASE}/diem-don/sua`) return stopEditPage(env, url);
  if (path === `${BASE}/diem-don/mo-link`) return resolveMapsLink(url);
  if (path === `${BASE}/diem-don/luu` && form) return saveStop(env, form);
  if (path === `${BASE}/diem-don/xoa` && form) return deleteStop(env, form);
  if (path === `${BASE}/vexere`) return vexereAdmin(env, url, { base: `${BASE}/vexere`, dirs: DIRECTIONS, frame: devLayout, active: 'vexere' });
  if (path === `${BASE}/vexere/cap-nhat` && form) return vexereRunNow(env, `${BASE}/vexere`);
  if (path === `${BASE}/vexere/thu` && method === 'GET') return vexereProbe(env, url);
  return html(devLayout('Không tìm thấy', `<h1>Không có trang này</h1><p><a href="${BASE}/">Về trang tổng quan</a></p>`), { status: 404 });
}

