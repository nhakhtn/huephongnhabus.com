// Đăng nhập trang quản trị bằng một mật khẩu (Worker secret ADMIN_PASSWORD).
// Phiên đăng nhập là cookie có chữ ký HMAC; đổi mật khẩu thì mọi phiên cũ hết hiệu lực.
const COOKIE = 'hpn_admin';
const SESSION_DAYS = 7;
const MAX_FAILS = 10;      // số lần sai tối đa
const FAIL_WINDOW = 15;    // trong bao nhiêu phút

const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', key, enc.encode(msg));
}

function sameBytes(a, b) {
  const x = new Uint8Array(a), y = new Uint8Array(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

const getCookie = (req, name) => {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? m[1] : null;
};

export const clientIp = (req) => req.headers.get('cf-connecting-ip') || 'local';

export async function isLoggedIn(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const v = getCookie(req, COOKIE);
  if (!v) return false;
  const [exp, sig] = v.split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const good = b64url(await hmac(env.ADMIN_PASSWORD, `admin:${exp}`));
  return good.length === sig.length && sameBytes(enc.encode(good), enc.encode(sig));
}

// path: /admin (quản trị trang thật) hoặc /dangphattrien/admin (quản trị trang đang phát triển), cùng mật khẩu
export async function sessionCookie(env, secure, path = '/admin') {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const sig = b64url(await hmac(env.ADMIN_PASSWORD, `admin:${exp}`));
  return `${COOKIE}=${exp}.${sig}; Path=${path}; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`;
}

export const clearCookie = (secure, path = '/admin') => `${COOKIE}=; Path=${path}; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;

export async function tooManyFails(db, ip) {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND created_at > datetime('now', ?)`)
    .bind(ip, `-${FAIL_WINDOW} minutes`).first();
  return (row?.n || 0) >= MAX_FAILS;
}

export async function checkPassword(env, given) {
  // So sánh qua HMAC để thời gian so sánh không lộ độ dài hay nội dung mật khẩu
  const [a, b] = await Promise.all([hmac('cmp', String(given || '')), hmac('cmp', env.ADMIN_PASSWORD)]);
  return sameBytes(a, b);
}

export async function recordFail(db, ip) {
  await db.batch([
    db.prepare('INSERT INTO login_attempts (ip) VALUES (?)').bind(ip),
    db.prepare(`DELETE FROM login_attempts WHERE created_at < datetime('now', '-1 day')`),
  ]);
}

export const clearFails = (db, ip) => db.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();

// Chặn gửi form từ trang khác (CSRF): yêu cầu POST phải đến từ chính trang này
export function sameOrigin(req) {
  const url = new URL(req.url);
  const origin = req.headers.get('origin');
  if (origin) return origin === url.origin;
  const ref = req.headers.get('referer');
  return !!ref && ref.startsWith(url.origin + '/');
}
