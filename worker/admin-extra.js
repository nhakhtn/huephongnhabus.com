// Phần quản trị thêm: thông tin liên hệ, Gmail gửi thư, câu hỏi thường gặp, đơn đặt vé.
import { esc } from '../src/shared/render.js';
import { LANGS } from '../src/i18n/langs.js';
import { CONTACT_KEYS, contactDefaults, contactHref, intlDigits, telegramUser } from '../src/shared/contact.js';
import site from '../src/data/site.json';
import { html, redirect, layout, str, flashOf, deleteBtn, toggleBtn } from './admin.js';
import { mailConfig, mailReady, sendMail, encryptSecret, EMAIL_RE } from './mail.js';
import { STATUS_VI, CONTACT_PREF_VI, customerMailText, formatDate, tripLabelFor, formatUsd, usdRate, nowUtc, payDeadline } from './booking.js';
import { toUsd, formatVnd } from '../src/i18n/ui.js';

const setSetting = (db, key, value) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value);
const okPhone = (p) => /^[+\d(][\d\s().-]{6,24}$/.test(p) && p.replace(/\D/g, '').length >= 8;
// Hạn thanh toán của đơn đã gửi hóa đơn, kèm chữ "quá hạn" khi đã qua
const deadlineHtml = (b) => {
  const d = b.status === 'da_gui_hoa_don' ? payDeadline(b) : null;
  if (!d) return '';
  const t = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
  return d < new Date() ? `<span style="color:#b91c1c;font-weight:600">${t} · quá hạn</span>` : esc(t);
};
const vnTime = (utc) => {
  try { return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(utc.replace(' ', 'T') + 'Z')); } catch { return utc; }
};

// ================= Thông tin liên hệ và công ty =================
const CONTACT_FIELDS = {
  hotline: ['Hotline', 'Nên ghi kèm mã nước để khách nước ngoài gọi được, ví dụ +84 912 345 678.'],
  whatsapp: ['Số WhatsApp', 'Hiện cho khách mọi ngôn ngữ. Để trống thì dùng số hotline.'],
  telegram: ['Telegram', 'Tên người dùng (ví dụ @huephongnhabus) hoặc số điện thoại. Để trống thì dùng số hotline.'],
  zalo: ['Số Zalo', 'Hiện cho khách mọi ngôn ngữ. Để trống thì dùng số hotline.'],
  email: ['Email liên hệ', 'Hiện ở chân trang và trang Liên hệ. Để trống thì ẩn.'],
  hours: ['Giờ làm việc', 'Ví dụ: 7:00 – 22:00 hằng ngày. Để trống thì ẩn.'],
  facebook: ['Facebook', 'Địa chỉ trang Facebook (https://…). Để trống thì ẩn.'],
  company_name: ['Tên công ty / hộ kinh doanh', 'Để trống thì ẩn.'],
  tax_code: ['Mã số thuế', 'Để trống thì ẩn.'],
  address: ['Địa chỉ', 'Để trống thì ẩn.'],
  license: ['Giấy phép kinh doanh', 'Ví dụ: Giấy chứng nhận ĐKKD số … do … cấp ngày …. Để trống thì ẩn.'],
};

async function savedContact(db) {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'contact'").first();
  try { return { ...contactDefaults(site), ...JSON.parse(row?.value || '{}') }; } catch { return contactDefaults(site); }
}

export async function contactPage(env, url, values = null, error = '') {
  const v = values || await savedContact(env.DB);
  const field = (k) => {
    const [label, hint] = CONTACT_FIELDS[k];
    const link = v[k] && contactHref(k, k === 'whatsapp' || k === 'zalo' ? v[k] || v.hotline : v[k]);
    return `<label>${esc(label)} <span class="hint">${esc(hint)}</span><input name="${k}" maxlength="200" value="${esc(v[k] || '')}">${link ? `<span class="hint">Liên kết: <a href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a></span>` : ''}</label>`;
  };
  const body = `<h1>Thông tin liên hệ và công ty</h1>
<p class="muted">Lưu xong là trang khách đổi ngay, ở mọi ngôn ngữ. Khách tiếng Việt thấy Zalo và hotline; khách nước ngoài thấy WhatsApp, Telegram và hotline.</p>
<div class="card"><form class="f" method="post" action="/admin/thong-tin">
<h2 style="margin-top:0">Kênh liên hệ</h2>
${['hotline', 'whatsapp', 'telegram', 'zalo', 'email', 'hours', 'facebook'].map(field).join('')}
<h2>Thông tin doanh nghiệp (chân trang)</h2>
${['company_name', 'tax_code', 'address', 'license'].map(field).join('')}
<div><button class="btn btn-p">Lưu thông tin</button></div></form></div>`;
  return html(layout('Thông tin liên hệ', body, { active: 'info', flash: flashOf(url), error }), { status: error ? 400 : 200 });
}

export async function saveContact(env, url, form) {
  const v = {};
  for (const k of CONTACT_KEYS) v[k] = str(form.get(k), 200);
  const errs = [];
  for (const k of ['hotline', 'whatsapp', 'zalo']) if (v[k] && !okPhone(v[k])) errs.push(`${CONTACT_FIELDS[k][0]} chưa đúng dạng số điện thoại.`);
  if (v.telegram) {
    const u = telegramUser(v.telegram);
    if (!/^[A-Za-z0-9_]{4,32}$/.test(u) && !okPhone(u)) errs.push('Telegram cần là tên người dùng (chữ, số, dấu gạch dưới) hoặc số điện thoại.');
  }
  if (v.email && !EMAIL_RE.test(v.email)) errs.push('Email liên hệ chưa đúng.');
  if (v.facebook && !/^https:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me)\//i.test(v.facebook)) errs.push('Facebook cần là địa chỉ https://facebook.com/…');
  if (!v.hotline) errs.push('Cần có hotline.');
  if (errs.length) return contactPage(env, url, v, errs.join(' '));
  await setSetting(env.DB, 'contact', JSON.stringify(v)).run();
  return redirect('/admin/thong-tin/?msg=saved');
}

// ================= Gmail gửi thư báo =================
export async function emailPage(env, url, { flash = '', error = '', values = null } = {}) {
  const cfg = await mailConfig(env);
  const v = values || cfg;
  const passState = !cfg.hasPass ? '<span class="badge off">Chưa có</span>'
    : cfg.passOk ? '<span class="badge">Đã lưu (được mã hóa)</span>'
      : '<span class="badge off">Không đọc được, cần nhập lại</span>';
  const body = `<h1>Gmail gửi thư báo</h1>
<p class="muted">Trang web dùng Gmail này để báo cho bạn khi có đơn đặt vé hoặc lời nhắn mới, và gửi thư xác nhận cho khách có để lại email.</p>
<div class="card"><form class="f" method="post" action="/admin/email" autocomplete="off">
<label>Địa chỉ Gmail gửi thư<input type="email" name="mail_user" maxlength="120" value="${esc(v.user || '')}" placeholder="tenban@gmail.com"></label>
<label>Mật khẩu ứng dụng Gmail ${passState}
<span class="hint">16 ký tự Google cấp, không phải mật khẩu đăng nhập Gmail. Để trống thì giữ mật khẩu đã lưu.</span>
<input type="password" name="mail_pass" maxlength="64" autocomplete="new-password" value=""></label>
<label>Nhận thư báo tại <span class="hint">Để trống thì gửi về chính địa chỉ Gmail trên.</span><input type="email" name="mail_to" maxlength="120" value="${esc(values ? v.to : (v.to === v.user ? '' : v.to) || '')}"></label>
<label>Tên người gửi<input name="mail_from_name" maxlength="80" value="${esc(v.fromName || '')}"></label>
<label class="chk"><input type="checkbox" name="notify_admin" value="1"${v.notifyAdmin ? ' checked' : ''}> Báo cho tôi khi có đơn đặt vé hoặc lời nhắn mới</label>
<label class="chk"><input type="checkbox" name="notify_customer" value="1"${v.notifyCustomer ? ' checked' : ''}> Gửi thư cho khách khi nhận đơn (khách có để lại email)</label>
<div class="row"><button class="btn btn-p">Lưu</button></div></form>
<div class="row" style="margin-top:14px">
<form class="inline" method="post" action="/admin/email/thu"><button class="btn"${mailReady(cfg) ? '' : ' disabled'}>Gửi thư thử</button></form>
${cfg.hasPass ? `<form class="inline" method="post" action="/admin/email/xoa-mat-khau" onsubmit="return confirm('Xóa mật khẩu ứng dụng đã lưu?')"><button class="btn btn-d">Xóa mật khẩu đã lưu</button></form>` : ''}
</div></div>
<div class="card"><h2 style="margin-top:0">Cách lấy mật khẩu ứng dụng Gmail</h2><ol>
<li>Bật Xác minh 2 bước cho tài khoản Google tại <a href="https://myaccount.google.com/security" target="_blank" rel="noopener">myaccount.google.com/security</a>.</li>
<li>Vào <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">myaccount.google.com/apppasswords</a>, đặt tên (ví dụ: Website vé xe) rồi bấm Tạo.</li>
<li>Chép 16 ký tự Google hiện ra, dán vào ô Mật khẩu ứng dụng ở trên rồi bấm Lưu, sau đó bấm Gửi thư thử.</li>
</ol><p class="hint">Nên dùng một Gmail riêng cho trang web. Muốn thu hồi, xóa mật khẩu ứng dụng đó trong tài khoản Google.</p></div>`;
  return html(layout('Gmail', body, { active: 'mail', flash: flash || flashOf(url), error }), { status: error ? 400 : 200 });
}

export async function saveEmail(env, url, form) {
  const user = str(form.get('mail_user'), 120), to = str(form.get('mail_to'), 120), fromName = str(form.get('mail_from_name'), 80).replace(/[\r\n]/g, ' ');
  const pass = String(form.get('mail_pass') || '').replace(/\s+/g, '');
  const notifyAdmin = form.get('notify_admin') ? '1' : '0', notifyCustomer = form.get('notify_customer') ? '1' : '0';
  const values = { user, to, fromName, notifyAdmin: notifyAdmin === '1', notifyCustomer: notifyCustomer === '1' };
  if (user && !EMAIL_RE.test(user)) return emailPage(env, url, { error: 'Địa chỉ Gmail chưa đúng.', values });
  if (to && !EMAIL_RE.test(to)) return emailPage(env, url, { error: 'Địa chỉ nhận thư báo chưa đúng.', values });
  if (pass && !/^[A-Za-z0-9]{12,32}$/.test(pass)) return emailPage(env, url, { error: 'Mật khẩu ứng dụng thường gồm 16 chữ cái. Bạn kiểm tra lại nhé.', values });
  const db = env.DB;
  const stmts = [setSetting(db, 'mail_user', user), setSetting(db, 'mail_to', to), setSetting(db, 'mail_from_name', fromName),
    setSetting(db, 'mail_notify_admin', notifyAdmin), setSetting(db, 'mail_notify_customer', notifyCustomer)];
  if (pass) stmts.push(setSetting(db, 'mail_pass_enc', await encryptSecret(env, pass)));
  await db.batch(stmts);
  return redirect('/admin/email/?msg=saved');
}

export async function testEmail(env, url) {
  const cfg = await mailConfig(env);
  if (!mailReady(cfg)) return emailPage(env, url, { error: 'Cần lưu địa chỉ Gmail và mật khẩu ứng dụng trước.' });
  const r = await sendMail(env, cfg, {
    to: cfg.to, subject: 'Thư thử từ trang Huế Phong Nha Bus',
    text: `Gmail đã cài đúng. Trang web sẽ gửi thư báo đơn đặt vé và lời nhắn mới về địa chỉ này.\n\n${site.url}/admin/`,
  });
  return r.ok ? emailPage(env, url, { flash: `Đã gửi thư thử tới ${cfg.to}. Bạn kiểm tra hộp thư (cả mục Thư rác).` }) : emailPage(env, url, { error: `Chưa gửi được: ${r.error}` });
}

export async function clearEmailPass(env) {
  await env.DB.prepare("DELETE FROM settings WHERE key = 'mail_pass_enc'").run();
  return redirect('/admin/email/?msg=deleted');
}

// ================= Câu hỏi thường gặp =================
const parseFaq = (s) => { try { return JSON.parse(s || '{}'); } catch { return {}; } };

export async function faqList(env, url) {
  const list = (await env.DB.prepare('SELECT * FROM faqs ORDER BY sort, id').all()).results;
  const rows = list.map((f) => {
    const c = parseFaq(f.content);
    const langs = LANGS.filter((l) => c[l.code]?.q).length;
    return `<tr class="${f.active ? '' : 'off'}"><td>${f.sort}</td><td><b>${esc(c.vi?.q || c.en?.q || '(chưa có câu hỏi)')}</b><div class="hint">${esc(c.en?.q || '')}</div></td>
<td>${langs}/${LANGS.length} ngôn ngữ</td><td>${f.active ? '<span class="badge">Đang hiện</span>' : '<span class="badge off">Đang ẩn</span>'}</td>
<td><div class="row"><a class="btn" href="/admin/cau-hoi/${f.id}">Sửa</a>${toggleBtn(`/admin/cau-hoi/${f.id}/bat-tat`, f.active)}${deleteBtn(`/admin/cau-hoi/${f.id}/xoa`, 'câu hỏi này')}</div></td></tr>`;
  }).join('');
  const body = `<h1>Câu hỏi thường gặp</h1>
<p><a class="btn btn-p" href="/admin/cau-hoi/moi">+ Thêm câu hỏi</a> <span class="hint">Hiện ở trang chủ và trang Câu hỏi thường gặp. Ngôn ngữ nào chưa dịch thì khách thấy bản tiếng Anh.</span></p>
<div class="scroll"><table><thead><tr><th>Thứ tự</th><th>Câu hỏi</th><th>Bản dịch</th><th>Trạng thái</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">Chưa có câu hỏi nào.</td></tr>'}</tbody></table></div>`;
  return html(layout('Câu hỏi thường gặp', body, { active: 'faq', flash: flashOf(url) }));
}

export async function faqForm(env, id, values = null, error = '') {
  let f = values;
  if (!f && id) {
    const row = await env.DB.prepare('SELECT * FROM faqs WHERE id = ?').bind(id).first();
    if (!row) return html(layout('Không thấy', '<h1>Không thấy câu hỏi này</h1>'), { status: 404 });
    f = { ...row, content: parseFaq(row.content) };
  }
  if (!f) {
    const max = await env.DB.prepare('SELECT MAX(sort) AS m FROM faqs').first();
    f = { sort: (max?.m || 0) + 10, active: 1, content: {} };
  }
  const block = (l) => {
    const c = f.content[l.code] || {};
    const req = l.code === 'vi' || l.code === 'en';
    return `<details class="card" style="margin:0"${req || c.q ? ' open' : ''}><summary><b>${esc(l.name)}</b>${req ? ' <span class="hint">(bắt buộc)</span>' : ''}</summary>
<div class="f" style="margin-top:10px"><label>Câu hỏi<input name="q_${l.code}" maxlength="300" lang="${l.code}" value="${esc(c.q || '')}"${req ? ' required' : ''}></label>
<label>Trả lời<textarea name="a_${l.code}" maxlength="2000" lang="${l.code}"${req ? ' required' : ''}>${esc(c.a || '')}</textarea></label></div></details>`;
  };
  const body = `<h1>${id ? 'Sửa' : 'Thêm'} câu hỏi</h1><form class="f" method="post" action="/admin/cau-hoi/luu" style="max-width:820px">
<input type="hidden" name="id" value="${esc(id || '')}">
<div class="card"><div class="two"><label>Thứ tự <span class="hint">số nhỏ hiện trước</span><input type="number" name="sort" value="${esc(f.sort)}"></label>
<label class="chk" style="align-self:end"><input type="checkbox" name="active" value="1"${f.active ? ' checked' : ''}> Hiện trên trang</label></div></div>
${LANGS.map(block).join('')}
<div class="row"><button class="btn btn-p">Lưu câu hỏi</button><a class="btn" href="/admin/cau-hoi/">Hủy</a></div></form>`;
  return html(layout('Câu hỏi thường gặp', body, { active: 'faq', error }), { status: error ? 400 : 200 });
}

export async function saveFaq(env, form) {
  const id = Number(form.get('id')) || null;
  const content = {};
  for (const l of LANGS) {
    const q = str(form.get(`q_${l.code}`), 300), a = str(form.get(`a_${l.code}`), 2000);
    if (q) content[l.code] = { q, a };
  }
  const f = { sort: Number.parseInt(form.get('sort'), 10) || 0, active: form.get('active') ? 1 : 0, content };
  if (!content.vi?.a || !content.en?.a) return faqForm(env, id, f, 'Cần có câu hỏi và trả lời bằng tiếng Việt và tiếng Anh.');
  if (id) await env.DB.prepare("UPDATE faqs SET sort = ?, active = ?, content = ?, updated_at = datetime('now') WHERE id = ?").bind(f.sort, f.active, JSON.stringify(content), id).run();
  else await env.DB.prepare('INSERT INTO faqs (sort, active, content) VALUES (?, ?, ?)').bind(f.sort, f.active, JSON.stringify(content)).run();
  return redirect('/admin/cau-hoi/?msg=saved');
}

export async function faqAction(env, id, action) {
  if (action === 'bat-tat') await env.DB.prepare('UPDATE faqs SET active = 1 - active WHERE id = ?').bind(id).run();
  if (action === 'xoa') await env.DB.prepare('DELETE FROM faqs WHERE id = ?').bind(id).run();
  return redirect(`/admin/cau-hoi/?msg=${action === 'xoa' ? 'deleted' : 'toggled'}`);
}

// ================= Đơn đặt vé =================
const ST_BADGE = { moi: 'background:#fef3c7;color:#92400e', da_xac_nhan: '', da_gui_hoa_don: 'background:#ede9fe;color:#5b21b6', da_thanh_toan: 'background:#ccfbf1;color:#115e59', da_lay_ve: 'background:#dbeafe;color:#1e40af', da_huy: 'background:#fee2e2;color:#b91c1c' };
const stBadge = (s) => `<span class="badge" style="${ST_BADGE[s] || ''}">${esc(STATUS_VI[s] || s)}</span>`;
const LANG_NAME = Object.fromEntries(LANGS.map((l) => [l.code, l.name]));
const waLink = (phone) => `https://wa.me/${intlDigits(phone)}`;
// Liên kết mở đúng kênh khách chọn
const prefLink = (b) => {
  const p = b.customer_phone || '';
  switch (b.contact_pref) {
    case 'whatsapp': return waLink(p);
    case 'telegram': return `https://t.me/+${intlDigits(p)}`;
    case 'zalo': return `https://zalo.me/${p.replace(/\D/g, '')}`;
    case 'phone': return `tel:${p.replace(/[^\d+]/g, '')}`;
    case 'email': return b.customer_email ? `mailto:${b.customer_email}` : '';
    default: return '';
  }
};
const prefHtml = (b) => {
  const label = CONTACT_PREF_VI[b.contact_pref];
  if (!label) return '';
  const href = prefLink(b);
  return href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>` : esc(label);
};

export async function bookingList(env, url) {
  const st = url.searchParams.get('st') || 'moi';
  const counts = Object.fromEntries((await env.DB.prepare('SELECT status, COUNT(*) AS n FROM bookings GROUP BY status').all()).results.map((r) => [r.status, r.n]));
  const where = st === 'all' ? '' : 'WHERE status = ?';
  const q = env.DB.prepare(`SELECT * FROM bookings ${where} ORDER BY ${st === 'moi' ? 'travel_date, id' : 'id DESC'} LIMIT 300`);
  const list = (await (st === 'all' ? q : q.bind(st)).all()).results;
  const tabs = [...Object.entries(STATUS_VI), ['all', 'Tất cả']];
  const rows = list.map((b) => `<tr><td><a href="/admin/dat-ve/${encodeURIComponent(b.code)}/"><b>${esc(b.code)}</b></a><div class="hint">${esc(vnTime(b.created_at))}</div></td>
<td><b>${esc(b.travel_date)}</b><div class="hint">${esc(b.trip_info || b.trip_id || '')}</div></td><td>${b.seats}</td>
<td>${esc(b.customer_name)}<div class="hint"><a href="tel:${esc(b.customer_phone.replace(/[^\d+]/g, ''))}">${esc(b.customer_phone)}</a> · <a href="${esc(waLink(b.customer_phone))}" target="_blank" rel="noopener">WhatsApp</a>${b.lang ? ` · ${esc(LANG_NAME[b.lang] || b.lang)}` : ''}${b.contact_pref ? ` · muốn qua ${prefHtml(b)}` : ''}</div></td>
<td>${stBadge(b.status)}${deadlineHtml(b) ? `<div class="hint">hạn trả ${deadlineHtml(b)}</div>` : ''}</td><td><a class="btn" href="/admin/dat-ve/${encodeURIComponent(b.code)}/">Xem</a></td></tr>`).join('');
  const body = `<h1>Đơn đặt vé</h1>
<div class="tabs">${tabs.map(([k, l]) => `<a href="/admin/dat-ve/?st=${k}"${k === st ? ' class="on"' : ''}>${l}${k !== 'all' && counts[k] ? ` (${counts[k]})` : ''}</a>`).join('')}</div>
<p class="hint">Các bước: khách đặt trên trang → bạn hỏi chỗ nhà xe và nhắn khách qua kênh khách chọn (Đã xác nhận chỗ) → gửi hóa đơn PayPal tới email khách (Đã gửi hóa đơn) → khách trả xong (Đã thanh toán) → gửi thông tin vé (Đã có vé). Khách tra cứu được bằng mã vé kèm số điện thoại hoặc email.</p>
<div class="scroll"><table><thead><tr><th>Mã · lúc đặt</th><th>Ngày đi · chuyến</th><th>Khách</th><th>Người đặt</th><th>Trạng thái</th><th></th></tr></thead>
<tbody>${rows || '<tr><td colspan="6" class="muted">Không có đơn nào.</td></tr>'}</tbody></table></div>`;
  return html(layout('Đơn đặt vé', body, { active: 'book', flash: flashOf(url) }));
}

// Ô chép nhanh nội dung để lập hóa đơn PayPal
async function invoiceBox(env, b) {
  if (!b.customer_email || ['da_huy', 'da_lay_ve'].includes(b.status)) return '';
  const vi = b.lang === 'vi';
  const item = `${vi ? 'Vé xe' : 'Bus ticket'} ${b.code} · ${await tripLabelFor(env, b, vi ? 'vi' : 'en')} · ${b.travel_date} · ${b.seats} ${vi ? 'khách' : b.seats > 1 ? 'passengers' : 'passenger'}`;
  return `<h2>Lập hóa đơn PayPal</h2><div class="card">
<p class="hint">Trong PayPal chọn Gửi hóa đơn (Send invoice), chọn đồng tiền USD, dán email, nội dung và số tiền dưới đây. Gửi xong thì đổi trạng thái sang Đã gửi hóa đơn: từ lúc đó khách có ${site.holdHours} giờ để trả, trang tra vé và thư cho khách ghi rõ hạn.</p>
<label class="f">Email khách<input readonly value="${esc(b.customer_email)}" onclick="this.select()"></label>
<label class="f">Nội dung <span class="hint">viết theo ngôn ngữ khách (tiếng Anh cho khách nước ngoài)</span><input readonly value="${esc(item)}" onclick="this.select()"></label>
<label class="f">Số tiền (USD) <span class="hint">lấy từ ô Số tiền trên hóa đơn PayPal bên dưới; tổng tiền đồng ${b.total_price ? esc(formatVnd(b.total_price)) : 'chưa có'}</span><input readonly value="${b.invoice_usd ? (b.invoice_usd / 100).toFixed(2) : ''}" onclick="this.select()"></label></div>`;
}

export async function bookingDetail(env, url, code, { flash = '', error = '' } = {}) {
  const b = await env.DB.prepare('SELECT * FROM bookings WHERE code = ?').bind(code).first();
  if (!b) return html(layout('Không thấy đơn', '<h1>Không thấy đơn này</h1><p><a href="/admin/dat-ve/">Về danh sách đơn</a></p>', { active: 'book' }), { status: 404 });
  const cfg = await mailConfig(env);
  const canMail = mailReady(cfg) && b.customer_email;
  const row = (k, v) => (v ? `<tr><th style="width:170px">${k}</th><td>${v}</td></tr>` : '');
  const body = `<p><a href="/admin/dat-ve/">← Danh sách đơn</a></p><h1>Đơn ${esc(b.code)} ${stBadge(b.status)}</h1>
<div class="scroll"><table>
${row('Chuyến', esc(b.trip_info || b.trip_id))}${row('Ngày đi', `<b>${esc(b.travel_date)}</b> · ${esc(formatDate(b.travel_date, 'vi'))}`)}${row('Số khách', b.seats)}
${row('Họ tên', esc(b.customer_name))}
${row('Điện thoại', `<a href="tel:${esc(b.customer_phone.replace(/[^\d+]/g, ''))}">${esc(b.customer_phone)}</a> · <a href="${esc(waLink(b.customer_phone))}" target="_blank" rel="noopener">Nhắn WhatsApp</a> · <a href="https://zalo.me/${esc(b.customer_phone.replace(/\D/g, ''))}" target="_blank" rel="noopener">Zalo</a>`)}
${row('Email', b.customer_email ? `<a href="mailto:${esc(b.customer_email)}">${esc(b.customer_email)}</a>` : '<span class="muted">không có</span>')}
${row('Muốn liên hệ qua', prefHtml(b))}${row('Hạn thanh toán', deadlineHtml(b))}
${row('Khách sạn, địa chỉ ở Huế', esc(b.pickup))}${row('Ghi chú của khách', `<span style="white-space:pre-wrap">${esc(b.note)}</span>`)}
${row('Ngôn ngữ khách', esc(LANG_NAME[b.lang] || b.lang || ''))}${row('Lúc đặt', esc(vnTime(b.created_at)))}${row('Cập nhật', b.updated_at ? esc(vnTime(b.updated_at)) : '')}
</table></div>
${await invoiceBox(env, b)}
<h2>Xử lý đơn</h2>
<div class="card"><form class="f" method="post" action="/admin/dat-ve/${encodeURIComponent(b.code)}/luu">
<div class="two"><label>Trạng thái<select name="status">${Object.entries(STATUS_VI).map(([k, l]) => `<option value="${k}"${k === b.status ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
<label>Tổng tiền (đồng) <span class="hint">tạm tính theo giá chuyến; sửa nếu khác</span><input type="number" name="total_price" min="0" step="1000" value="${esc(b.total_price ?? '')}"></label></div>
<label>Số tiền trên hóa đơn PayPal (USD) <span class="hint">Tự tính khi khách đặt: giá đô la Mỹ mỗi vé × số khách. Khách thấy số này khi tra vé. Sửa nếu bạn đổi giá; để trống thì tự tính lại từ tổng tiền đồng.</span><input type="number" name="invoice_usd" min="0" step="0.01" inputmode="decimal" value="${b.invoice_usd ? (b.invoice_usd / 100).toFixed(2) : ''}"></label>
<label>Lời nhắn cho khách <span class="hint">Khách thấy khi tra vé và trong thư. Nên viết tiếng Anh cho khách nước ngoài (ví dụ giờ đón, số xe).</span><textarea name="admin_note" maxlength="1000">${esc(b.admin_note || '')}</textarea></label>
<label class="chk"><input type="checkbox" name="send_mail" value="1"${canMail ? ' checked' : ' disabled'}> Gửi thư báo cho khách ${canMail ? `(${esc(b.customer_email)})` : `<span class="hint">(${b.customer_email ? 'chưa cài Gmail' : 'khách không để lại email'})</span>`}</label>
<div class="row"><button class="btn btn-p">Lưu</button></div></form></div>
<div class="row">${deleteBtn(`/admin/dat-ve/${encodeURIComponent(b.code)}/xoa`, `đơn ${b.code}`)} <span class="hint">Chỉ xóa đơn rác. Đơn thật nên chuyển sang Đã hủy.</span></div>`;
  return html(layout(`Đơn ${b.code}`, body, { active: 'book', flash: flash || flashOf(url), error }));
}

export async function saveBooking(env, url, code, form) {
  const b = await env.DB.prepare('SELECT * FROM bookings WHERE code = ?').bind(code).first();
  if (!b) return redirect('/admin/dat-ve/');
  const status = Object.hasOwn(STATUS_VI, form.get('status')) ? form.get('status') : b.status;
  const tp = form.get('total_price');
  const total = tp === '' || tp == null ? null : Number(tp);
  if (total !== null && (!Number.isInteger(total) || total < 0)) return bookingDetail(env, url, code, { error: 'Tổng tiền phải là số nguyên, không âm.' });
  const note = str(form.get('admin_note'), 1000);
  const usdRaw = String(form.get('invoice_usd') ?? '').trim().replace(',', '.');
  let usd = usdRaw === '' ? null : Math.round(Number(usdRaw) * 100);
  if (usd !== null && (!Number.isFinite(usd) || usd < 0 || usd > 10000000)) return bookingDetail(env, url, code, { error: 'Số tiền USD chưa đúng, ví dụ 27.50.' });
  if (usd === null && total) usd = toUsd(total / (b.seats || 1), await usdRate(env)) * (b.seats || 1) * 100; // làm tròn lên theo từng vé
  // Bắt đầu tính giờ giữ chỗ khi đơn vừa chuyển sang Đã gửi hóa đơn
  const invoicedAt = status === 'da_gui_hoa_don' && b.status !== 'da_gui_hoa_don' ? nowUtc() : b.invoiced_at;
  await env.DB.prepare("UPDATE bookings SET status = ?, total_price = ?, admin_note = ?, invoice_usd = ?, invoiced_at = ?, updated_at = datetime('now') WHERE code = ?").bind(status, total, note || null, usd, invoicedAt || null, code).run();
  if (form.get('send_mail') && b.customer_email) {
    const cfg = await mailConfig(env);
    if (!mailReady(cfg)) return bookingDetail(env, url, code, { error: 'Đã lưu, nhưng chưa gửi thư vì chưa cài Gmail.' });
    const m = await customerMailText(env, { ...b, status, total_price: total, admin_note: note, invoice_usd: usd, invoiced_at: invoicedAt }, 'update');
    const r = await sendMail(env, cfg, { to: b.customer_email, ...m, replyTo: cfg.to });
    return r.ok ? bookingDetail(env, url, code, { flash: `Đã lưu và gửi thư cho ${b.customer_email}.` }) : bookingDetail(env, url, code, { error: `Đã lưu, nhưng chưa gửi được thư: ${r.error}` });
  }
  return redirect(`/admin/dat-ve/${encodeURIComponent(code)}/?msg=saved`);
}

export async function deleteBooking(env, code) {
  await env.DB.prepare('DELETE FROM bookings WHERE code = ?').bind(code).run();
  return redirect('/admin/dat-ve/?msg=deleted');
}

export const bookingPrice = (n) => (n ? formatVnd(n) : '–');
