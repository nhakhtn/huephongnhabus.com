// Gửi thư qua Gmail (SMTP, cổng 465, có mã hóa TLS) ngay từ Worker.
// Tài khoản và mật khẩu ứng dụng Gmail do quản trị nhập ở /admin/email/; mật khẩu được mã hóa trước khi lưu vào D1.
import { connect } from 'cloudflare:sockets';

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64utf8 = (s) => b64(enc.encode(s));
const oneLine = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim();
export const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

// ---- Mã hóa mật khẩu ứng dụng (AES-GCM, khóa lấy từ ADMIN_PASSWORD) ----
async function mailKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(`${env.ADMIN_PASSWORD}:mail`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function encryptSecret(env, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await mailKey(env), enc.encode(plain));
  return `v1:${b64(iv)}:${b64(new Uint8Array(ct))}`;
}
export async function decryptSecret(env, stored) {
  if (!stored || !stored.startsWith('v1:') || !env.ADMIN_PASSWORD) return null;
  try {
    const [, iv, ct] = stored.split(':');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await mailKey(env), unb64(ct));
    return dec.decode(pt);
  } catch { return null; } // đổi ADMIN_PASSWORD thì phải nhập lại mật khẩu ứng dụng
}

// ---- Đọc cấu hình thư từ D1 ----
export async function mailConfig(env) {
  const rows = (await env.DB.prepare("SELECT key, value FROM settings WHERE key LIKE 'mail_%'").all()).results;
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const pass = await decryptSecret(env, s.mail_pass_enc);
  return {
    user: s.mail_user || '', to: s.mail_to || s.mail_user || '', fromName: s.mail_from_name || 'Hue Phong Nha Bus',
    pass, hasPass: !!s.mail_pass_enc, passOk: !!pass,
    notifyAdmin: s.mail_notify_admin !== '0', notifyCustomer: s.mail_notify_customer !== '0',
  };
}
export const mailReady = (cfg) => !!(cfg.user && cfg.pass);

// ---- SMTP tối giản ----
function smtpSession(env) {
  const host = env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(env.SMTP_PORT || 465);
  const tls = (env.SMTP_TLS || 'on') !== 'off';
  const socket = connect({ hostname: host, port }, { secureTransport: tls ? 'on' : 'off', allowHalfOpen: false });
  const writer = socket.writable.getWriter();
  const reader = socket.readable.getReader();
  let buf = '';
  async function reply() {
    for (;;) {
      const lines = buf.split('\r\n');
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i])) {
          const text = lines.slice(0, i + 1).join('\n');
          buf = lines.slice(i + 1).join('\r\n');
          return { code: Number(lines[i].slice(0, 3)), text };
        }
      }
      const { value, done } = await reader.read();
      if (done) throw new Error('Máy chủ thư đóng kết nối');
      buf += dec.decode(value, { stream: true });
    }
  }
  async function cmd(line, expect, hide = false) {
    if (line !== null) await writer.write(enc.encode(line + '\r\n'));
    const r = await reply();
    if (!expect.includes(r.code)) {
      const shown = hide ? '(ẩn)' : line;
      throw new Error(`SMTP ${r.code} sau lệnh ${shown ?? 'kết nối'}: ${r.text.slice(0, 200)}`);
    }
    return r;
  }
  return { cmd, writer, close: () => socket.close().catch(() => {}) };
}

function buildMessage({ from, fromName, to, subject, text, replyTo }) {
  const body = b64utf8(text.replace(/\r?\n/g, '\r\n')).replace(/.{1,76}/g, '$&\r\n');
  const headers = [
    `From: =?UTF-8?B?${b64utf8(oneLine(fromName))}?= <${from}>`,
    `To: ${to.join(', ')}`,
    `Subject: =?UTF-8?B?${b64utf8(oneLine(subject))}?=`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${from.split('@')[1]}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
  ];
  if (replyTo && EMAIL_RE.test(replyTo)) headers.push(`Reply-To: ${oneLine(replyTo)}`);
  return headers.join('\r\n') + '\r\n\r\n' + body;
}

// Gửi một thư. Trả { ok: true } hoặc { ok: false, error } (không bao giờ ghi mật khẩu ra log)
export async function sendMail(env, cfg, { to, subject, text, replyTo }) {
  const list = (Array.isArray(to) ? to : [to]).map(oneLine).filter((a) => EMAIL_RE.test(a));
  if (!mailReady(cfg)) return { ok: false, error: 'Chưa cài Gmail' };
  if (!list.length) return { ok: false, error: 'Địa chỉ nhận không hợp lệ' };
  if (!EMAIL_RE.test(cfg.user)) return { ok: false, error: 'Địa chỉ Gmail không hợp lệ' };
  const s = smtpSession(env);
  const run = (async () => {
    await s.cmd(null, [220]);
    await s.cmd('EHLO huephongnhabus.com', [250]);
    await s.cmd('AUTH LOGIN', [334]);
    await s.cmd(b64utf8(cfg.user), [334], true);
    await s.cmd(b64utf8(cfg.pass.replace(/\s+/g, '')), [235], true);
    await s.cmd(`MAIL FROM:<${cfg.user}>`, [250]);
    for (const a of list) await s.cmd(`RCPT TO:<${a}>`, [250, 251]);
    await s.cmd('DATA', [354]);
    const msg = buildMessage({ from: cfg.user, fromName: cfg.fromName, to: list, subject, text, replyTo });
    await s.cmd(msg.replace(/^\./gm, '..') + '\r\n.', [250]);
    await s.cmd('QUIT', [221]).catch(() => {});
  })();
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('Quá thời gian chờ máy chủ thư')), 20000));
  try {
    await Promise.race([run, timeout]);
    return { ok: true };
  } catch (e) {
    const msg = String(e.message || e);
    console.error('Gửi thư lỗi:', msg);
    return { ok: false, error: /535|534/.test(msg) ? 'Gmail từ chối đăng nhập. Kiểm tra địa chỉ Gmail và mật khẩu ứng dụng.' : msg };
  } finally { s.close(); }
}
