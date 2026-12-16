// Worker đứng trước trang tĩnh (dist/).
// - Trang HTML: lấy bản tĩnh rồi điền giờ chạy, giá vé, thông báo từ D1 (worker/live.js)
// - /admin/...    : trang quản trị (worker/admin.js), cần mật khẩu ADMIN_PASSWORD
// - /api/contact  : nhận form liên hệ, lưu vào D1
// - /api/health   : kiểm tra kết nối D1
// - /media/<key>  : ảnh từ kho R2
import { loadLive, rewrite } from './live.js';
import { handleAdmin } from './admin.js';
import { clientIp } from './auth.js';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

async function contact(request, env) {
  if (request.method !== 'POST') return json({ message: 'Chỉ nhận POST' }, 405);
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ message: 'Yêu cầu không hợp lệ' }, 403);
  let form;
  try { form = await request.formData(); } catch { return json({ message: 'Dữ liệu không hợp lệ' }, 400); }
  if (form.get('website')) return json({ message: 'Đã gửi. Cảm ơn bạn!' }); // ô bẫy máy gửi rác
  const s = (k, n) => String(form.get(k) ?? '').trim().slice(0, n);
  const name = s('name', 100), phone = s('phone', 20), email = s('email', 120), message = s('message', 2000);
  if (!name || !message) return json({ message: 'Bạn nhập họ tên và nội dung giúp mình nhé.' }, 400);
  if (!/^[+\d][\d\s.-]{7,19}$/.test(phone)) return json({ message: 'Số điện thoại chưa đúng.' }, 400);
  const ip = clientIp(request);
  const recent = await env.DB.prepare(`SELECT COUNT(*) AS n FROM contact_messages WHERE ip = ? AND created_at > datetime('now', '-1 hour')`).bind(ip).first();
  if ((recent?.n || 0) >= 5) return json({ message: 'Bạn đã gửi nhiều lời nhắn. Vui lòng gọi hotline để được hỗ trợ ngay.' }, 429);
  await env.DB.prepare('INSERT INTO contact_messages (name, phone, email, message, ip) VALUES (?, ?, ?, ?, ?)').bind(name, phone, email || null, message, ip).run();
  return json({ message: 'Đã gửi lời nhắn. Chúng tôi sẽ liên hệ lại sớm.' });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/admin' || path.startsWith('/admin/')) return handleAdmin(request, env);
    if (path === '/api/contact') return contact(request, env);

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

    const res = await env.ASSETS.fetch(request);
    const type = res.headers.get('content-type') || '';
    if (request.method !== 'GET' || !type.includes('text/html') || (res.status !== 200 && res.status !== 404)) return res;
    try {
      const live = await loadLive(env.DB);
      const out = rewrite(new Response(res.body, res), live, path);
      const headers = new Headers(out.headers);
      headers.delete('etag');
      headers.set('cache-control', 'no-cache');
      return new Response(out.body, { status: res.status, headers });
    } catch (e) {
      console.error('Không đọc được D1, trả bản tĩnh', e);
      return env.ASSETS.fetch(request);
    }
  },
};
