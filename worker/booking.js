// Đặt vé qua form (lưu D1, chờ quản trị duyệt), tra cứu vé, và thư báo.
import site from '../src/data/site.json';
import { CONTENT } from './live.js';
import { clientIp } from './auth.js';
import { pageUrl, langInfo, CODES } from '../src/i18n/langs.js';
import { cityName, localName, toUsd, formatUsd } from '../src/i18n/ui.js';
export { formatUsd };
import { placeLabel } from '../src/shared/places.js';
import { bookableOnline } from '../src/shared/booking-window.js';

// Tỷ giá đô la Mỹ quản trị đặt ở Tổng quan (mặc định theo site.json)
export async function usdRate(env) {
  try {
    const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'usd_rate'").first();
    return Number(r?.value) || site.usdRate;
  } catch { return site.usdRate; }
}
// Hạn thanh toán: giữ chỗ site.holdHours giờ kể từ lúc chuyển đơn sang Đã gửi hóa đơn (invoiced_at, giờ UTC)
export const nowUtc = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
export const payDeadline = (b) => (b.invoiced_at ? new Date(new Date(b.invoiced_at.replace(' ', 'T') + 'Z').getTime() + site.holdHours * 36e5) : null);
const deadlineText = (b, lang, L) => {
  const d = payDeadline(b);
  if (!d || STATUS[b.status] !== 'invoiced') return '';
  return `${new Intl.DateTimeFormat(langInfo(lang).locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(d)} (${L.vnTime})`;
};
// Số tiền hóa đơn (cent): ô quản trị nhập; đơn cũ chưa có thì quy theo tổng tiền đồng
const invoiceCents = (b, rate) => b.invoice_usd || (b.total_price ? toUsd(b.total_price / (b.seats || 1), rate) * (b.seats || 1) * 100 : null);
import { contactDefaults, effective } from '../src/shared/contact.js';
import { getVexereTrips } from './vexere.js';
import { ROUTE_DIR, matchOperator, vnTimeNow } from './schedule.js';
import { mailConfig, mailReady, sendMail, EMAIL_RE } from './mail.js';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
// Thứ tự = các bước: đặt → xác nhận chỗ → gửi hóa đơn PayPal → khách trả tiền → có vé
export const STATUS = { moi: 'pending', da_xac_nhan: 'confirmed', da_gui_hoa_don: 'invoiced', da_thanh_toan: 'paid', da_lay_ve: 'done', da_huy: 'cancelled' };
export const STATUS_VI = { moi: 'Chờ duyệt', da_xac_nhan: 'Đã xác nhận chỗ', da_gui_hoa_don: 'Đã gửi hóa đơn', da_thanh_toan: 'Đã thanh toán', da_lay_ve: 'Đã có vé', da_huy: 'Đã hủy' };
// Kênh khách muốn được liên hệ
export const CONTACT_PREFS = ['whatsapp', 'telegram', 'zalo', 'phone', 'email'];
export const CONTACT_PREF_VI = { whatsapp: 'WhatsApp', telegram: 'Telegram', zalo: 'Zalo', phone: 'Gọi điện / tin nhắn SMS', email: 'Email' };
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const phoneNorm = (p) => String(p || '').replace(/\D/g, '').slice(-9);
export const vnToday = (offsetDays = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(Date.now() + offsetDays * 864e5));
const okPhone = (p) => /^[+\d(][\d\s().-]{6,24}$/.test(p) && p.replace(/\D/g, '').length >= 8;
const pickLangCode = (l) => (CODES.includes(l) ? l : 'en');

function sameOriginPost(request) {
  if (request.method !== 'POST') return json({ error: 'err' }, 405);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'err' }, 403);
  return null;
}

function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return 'HP' + [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

async function hits(env, kind, ip, minutes) {
  await env.DB.prepare('INSERT INTO rate_hits (kind, ip) VALUES (?, ?)').bind(kind, ip).run();
  if (Math.random() < 0.05) await env.DB.prepare("DELETE FROM rate_hits WHERE created_at < datetime('now', '-1 day')").run();
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM rate_hits WHERE kind = ? AND ip = ? AND created_at > datetime('now', ?)`)
    .bind(kind, ip, `-${minutes} minutes`).first();
  return r?.n || 0;
}

// Thông tin chuyến theo ngôn ngữ, đọc từ D1 (chuyến đã xóa thì dùng bản ghi lúc đặt)
const TRIP_SQL = `SELECT t.id, t.departure, t.price, o.name AS op_name, b.name AS bt_name, b.names AS bt_names,
  r.from_city, r.to_city, f.name AS from_name, d.name AS to_name
  FROM trips t JOIN operators o ON o.id = t.operator_id JOIN bus_types b ON b.id = t.bus_type
  JOIN routes r ON r.id = t.route_id JOIN cities f ON f.id = r.from_city JOIN cities d ON d.id = r.to_city WHERE t.id = ?`;
export const tripLabel = (t, lang) =>
  `${cityName(t.from_city, t.from_name, lang)} → ${cityName(t.to_city, t.to_name, lang)} · ${t.departure} · ${t.op_name} · ${localName(t.bt_name, t.bt_names, lang)}`;

// Đơn đặt chuyến Vexere không khớp chuyến nào trên trang lưu trip_id = 'vexere-<tuyến>' (chuyến giữ chỗ): dùng trip_info
const realTripId = (b) => (b.trip_id && !String(b.trip_id).startsWith('vexere-') ? b.trip_id : null);
// Nhãn cho khách của đơn chuyến Vexere: chỉ chiều, giờ, nhà xe, loại xe (bỏ phần ghi cho quản trị)
const tripInfoForCustomer = (b) => (String(b.trip_id || '').startsWith('vexere-') ? String(b.trip_info || '').split(' · ').slice(0, 4).join(' · ') : b.trip_info || '');

// Nhãn chuyến theo ngôn ngữ khách (dùng cho nội dung hóa đơn PayPal)
export async function tripLabelFor(env, b, lang) {
  const trip = realTripId(b) ? await env.DB.prepare(TRIP_SQL).bind(b.trip_id).first() : null;
  return trip ? tripLabel(trip, lang) : tripInfoForCustomer(b);
}

export const formatDate = (iso, lang) => {
  try {
    return new Intl.DateTimeFormat(langInfo(lang).locale, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
  } catch { return iso; }
};

// ---- Thư ----
async function contactsOf(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'contact'").first().catch(() => null);
  let saved = {};
  try { saved = JSON.parse(row?.value || '{}'); } catch { saved = {}; }
  return effective({ ...contactDefaults(site), ...saved });
}

export async function customerMailText(env, b, kind) {
  const lang = pickLangCode(b.lang || 'en');
  const c = CONTENT[lang];
  const m = c.mail, L = c.lookup;
  const trip = realTripId(b) ? await env.DB.prepare(TRIP_SQL).bind(b.trip_id).first() : null;
  const status = L.st[STATUS[b.status]] || b.status;
  const sub = (s) => s.replace('{code}', b.code).replace('{status}', status).replace('{name}', b.customer_name);
  const lines = [
    `${L.code}: ${b.code}`,
    `${L.status}: ${status}`,
    `${L.trip}: ${trip ? tripLabel(trip, lang) : tripInfoForCustomer(b)}`,
    `${L.date}: ${formatDate(b.travel_date, lang)}`,
    `${L.seats}: ${b.seats}`,
  ];
  if (b.contact_pref && c.book.via?.[b.contact_pref]) lines.push(`${L.via}: ${c.book.via[b.contact_pref]}`);
  if (b.pickup) lines.push(`${L.pickup}: ${b.pickup}`);
  const cents = invoiceCents(b, await usdRate(env));
  if (cents) lines.push(`${L.total}: ${formatUsd(cents, lang)}`);
  const dl = deadlineText(b, lang, L);
  if (dl) lines.push(`${L.payBy}: ${dl}`);
  if (b.admin_note) lines.push(`${L.note}: ${b.admin_note}`);
  const cts = await contactsOf(env);
  const link = site.url + pageUrl('lookup', lang) + '?code=' + encodeURIComponent(b.code);
  const reach = [cts.whatsapp ? `WhatsApp: ${cts.whatsapp}` : '', cts.telegram ? `Telegram: ${cts.telegram}` : '', cts.zalo ? `Zalo: ${cts.zalo}` : '', cts.hotline ? `Hotline: ${cts.hotline}` : '', cts.email ? `Email: ${cts.email}` : ''].filter(Boolean);
  const name = lang === 'vi' ? site.nameVi : site.name;
  const next = L.next?.[STATUS[b.status]];
  const text = [sub(m.hello), '', sub(kind === 'received' ? m.received : m.update), ...(next ? ['', next] : []), '', ...lines, '', m.check, link, '', m.contact, ...reach, '', name, site.url].join('\n');
  return { subject: sub(kind === 'received' ? m.receivedSubject : m.updateSubject), text };
}

async function notifyNewBooking(env, b) {
  const cfg = await mailConfig(env);
  if (!mailReady(cfg)) return;
  if (cfg.notifyAdmin && cfg.to) {
    const text = [
      `Có yêu cầu đặt vé mới ${b.code} (chờ duyệt).`, '',
      `Chuyến: ${b.trip_info}`, `Ngày đi: ${b.travel_date}`, `Số khách: ${b.seats}`,
      `Giá mỗi vé: ${b.unit_price ? formatUsd(toUsd(b.unit_price, b.rate) * 100, 'vi') : 'chưa có'}`,
      `Tổng tiền (số tiền hóa đơn PayPal): ${b.invoice_usd ? formatUsd(b.invoice_usd, 'vi') : 'chưa có'}`, '',
      `Họ tên: ${b.customer_name}`, `Điện thoại: ${b.customer_phone}`, `Email (gửi hóa đơn PayPal): ${b.customer_email || '(không có)'}`,
      `Khách muốn liên hệ qua: ${CONTACT_PREF_VI[b.contact_pref] || '(không chọn)'}`,
      `Khách sạn, địa chỉ đón/trả ở Huế: ${b.pickup || '(khách chưa ghi)'}`, `Ghi chú: ${b.note || '(không có)'}`, `Ngôn ngữ khách: ${b.lang}`, '',
      'Các bước: hỏi chỗ nhà xe → nhắn khách xác nhận chỗ → gửi hóa đơn PayPal tới email khách → khách trả xong thì đổi trạng thái đơn.',
      `Xử lý đơn: ${site.url}/admin/dat-ve/${encodeURIComponent(b.code)}/`,
      'Trả lời thư này là gửi thẳng cho khách.',
    ].join('\n');
    await sendMail(env, cfg, { to: cfg.to, subject: `[Đặt vé] ${b.code} · ${b.travel_date} · ${b.seats} khách · ${CONTACT_PREF_VI[b.contact_pref] || ''}`, text, replyTo: b.customer_email });
  }
  if (cfg.notifyCustomer && b.customer_email) {
    const m = await customerMailText(env, b, 'received');
    await sendMail(env, cfg, { to: b.customer_email, ...m, replyTo: cfg.to });
  }
}

export async function notifyNewMessage(env, msg) {
  const cfg = await mailConfig(env);
  if (!mailReady(cfg) || !cfg.notifyAdmin || !cfg.to) return;
  const text = [`Lời nhắn mới từ trang web.`, '', `Họ tên: ${msg.name}`, `Điện thoại: ${msg.phone}`, `Email: ${msg.email || '(không có)'}`, `Ngôn ngữ: ${msg.lang}`, '', msg.message, '', `Xem tại: ${site.url}/admin/tin-nhan/`].join('\n');
  await sendMail(env, cfg, { to: cfg.to, subject: `[Lời nhắn] ${msg.name}`, text, replyTo: msg.email });
}

// Chuyến Vexere khách chọn (thẻ chuyến có mã "vx:<trip_key>", xem worker/schedule.js) -> dữ liệu để lưu đơn.
// Bảng bookings cần trip_id có trong bảng trips: chuyến cùng nhà xe, cùng giờ trên trang thì dùng chuyến đó,
// không có thì dùng chuyến giữ chỗ 'vexere-<tuyến>' (migration 0028, đã tắt, không hiện trên trang).
// trip_info ghi đủ chuyến Vexere (giờ, nhà xe, loại xe, điểm đón, trả) để quản trị xem.
async function vexereBookingTrip(env, key, date) {
  let row = null;
  // Chiều có chuyến này (trip_key) trong ngày, hoặc ngày xa nhất đã có (ngày ngoài 15 ngày VPS lấy dùng lịch ngày đó)
  const dirs = (await env.DB.prepare('SELECT DISTINCT direction FROM vexere_trips WHERE trip_key = ? AND travel_date >= ?').bind(key, vnToday()).all()).results.map((x) => x.direction);
  for (const id of Object.keys(ROUTE_DIR).filter((rid) => dirs.includes(ROUTE_DIR[rid]))) {
    const v = await getVexereTrips(env.DB, ROUTE_DIR[id], date);
    const t = v.trips.find((x) => x.trip_key === key);
    if (t) { row = { ...t, routeId: id }; break; }
  }
  if (!row || row.status === 'full' || !row.dep_time) return null;
  if (date === vnToday() && row.dep_time <= vnTimeNow()) return { departed: true };
  // Chuyến chạy quá gần, không đủ giờ làm việc để hỏi chỗ nhà xe (src/shared/booking-window.js)
  if (!bookableOnline(date, row.dep_time)) return { tooLate: true };
  const route = await env.DB.prepare(`SELECT r.id, r.from_city, r.to_city, f.name AS from_name, d.name AS to_name
    FROM routes r JOIN cities f ON f.id = r.from_city JOIN cities d ON d.id = r.to_city WHERE r.id = ?`).bind(row.routeId).first();
  const ops = (await env.DB.prepare('SELECT id, name, active FROM operators').all()).results;
  const op = matchOperator(row.company_name, ops);
  if (op && !op.active) return null;
  const curated = op ? await env.DB.prepare(`SELECT id FROM trips WHERE active = 1 AND route_id = ? AND operator_id = ? AND departure = ?`).bind(row.routeId, op.id, row.dep_time).first() : null;
  const fromTo = route ? `${route.from_name} → ${route.to_name}` : row.routeId;
  const info = [fromTo, row.dep_time, row.company_name || op?.name || '', row.vehicle_type || '',
    row.pickup_name ? `đón: ${placeLabel(row.pickup_name, op?.id, op?.name, row.company_name)}` : '', row.dropoff_name ? `trả: ${placeLabel(row.dropoff_name, op?.id, op?.name, row.company_name)}` : '',
    `Vexere${row.estimated ? ` (ước theo lịch ngày ${row.from_date})` : ''}`].filter(Boolean).join(' · ');
  // Số chỗ còn: chỉ tin khi Vexere báo số chỗ thật (không phải ngày ước theo lịch, không phải chuyến "gọi để hỏi")
  const seatsLeft = !row.estimated && row.status !== 'calling' && typeof row.available_seats === 'number' ? row.available_seats : null;
  return { id: curated?.id || `vexere-${row.routeId}`, price: row.price || null, info, seatsLeft };
}

// ---- POST /api/booking ----
// preForm: dữ liệu đã đọc sẵn (API JSON cho trợ lý AI, worker/agent.js), có get(tên) như FormData; via: ghi chú nguồn đơn cho quản trị
export async function createBooking(request, env, ctx, preForm = null, via = '') {
  const bad = sameOriginPost(request);
  if (bad) return bad;
  let form = preForm;
  if (!form) try { form = await request.formData(); } catch { return json({ error: 'err' }, 400); }
  // Ô bẫy máy gửi rác (nhãn "Bỏ trống ô này"): giả vờ thành công, không lưu; ghi lại để biết có bao nhiêu lần bị chặn
  if (form.get('website')) {
    await env.DB.prepare('INSERT INTO rate_hits (kind, ip) VALUES (?, ?)').bind('honeypot', clientIp(request)).run().catch(() => {});
    console.warn('Đơn đặt vé bị chặn vì ô bẫy có chữ', clientIp(request));
    return json({ code: newCode() });
  }
  const s = (k, n) => String(form.get(k) ?? '').trim().slice(0, n);
  const lang = pickLangCode(s('lang', 5));
  const tripId = s('trip', 80), date = s('date', 10), name = s('name', 100), phone = s('phone', 25);
  const email = s('email', 120), pickup = s('pickup', 200), note = [via, s('note', 1000)].filter(Boolean).join(' ');
  const contactPref = CONTACT_PREFS.includes(s('contact', 10)) ? s('contact', 10) : (lang === 'vi' ? 'zalo' : 'whatsapp');
  const seats = Number.parseInt(s('seats', 3), 10);
  if (!tripId || !date || !name || !phone || !email) return json({ error: 'missing' }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < vnToday() || date > vnToday(180)) return json({ error: 'badDate' }, 400);
  if (!okPhone(phone)) return json({ error: 'badPhone' }, 400);
  if (!EMAIL_RE.test(email)) return json({ error: 'badEmail' }, 400);
  if (!Number.isInteger(seats) || seats < 1 || seats > 20) return json({ error: 'missing' }, 400);
  // Chống gửi tràn: tối đa 5 đơn/giờ cho cùng một số điện thoại hoặc email, và theo địa chỉ IP
  // (form trên trang 10 đơn/giờ vì khách sạn dùng chung mạng; API cho trợ lý AI 30 đơn/giờ vì các AI gửi từ ít địa chỉ IP chung)
  const ip = clientIp(request);
  const ipLimit = preForm ? 30 : 10;
  const recent = await env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM bookings WHERE ip = ? AND created_at > datetime('now', '-1 hour')) AS by_ip,
      (SELECT COUNT(*) FROM bookings WHERE (phone_norm = ? OR email_norm = ?) AND created_at > datetime('now', '-1 hour')) AS by_contact`)
    .bind(ip, phoneNorm(phone), email.toLowerCase()).first();
  if ((recent?.by_ip || 0) >= ipLimit || (recent?.by_contact || 0) >= 5) return json({ error: 'tooMany' }, 429);
  const trip = tripId.startsWith('vx:') ? await vexereBookingTrip(env, tripId.slice(3), date)
    : await env.DB.prepare(TRIP_SQL + ' AND t.active = 1').bind(tripId).first();
  if (trip?.departed) return json({ error: 'badDate' }, 400);
  if (trip?.tooLate) return json({ error: 'tooLate' }, 400);
  if (!trip) return json({ error: 'err' }, 400);
  if (!tripId.startsWith('vx:') && trip.departure && !bookableOnline(date, trip.departure)) return json({ error: 'tooLate' }, 400);
  if (trip.seatsLeft != null && seats > trip.seatsLeft) return json({ error: 'noSeats', seatsLeft: trip.seatsLeft }, 400);
  const rate = await usdRate(env);
  const b = {
    trip_id: trip.id, travel_date: date, seats, customer_name: name, customer_phone: phone, customer_email: email || null,
    note: note || null, total_price: trip.price ? trip.price * seats : null, invoice_usd: trip.price ? toUsd(trip.price, rate) * seats * 100 : null, status: 'moi', lang, pickup: pickup || null,
    phone_norm: phoneNorm(phone), email_norm: email ? email.toLowerCase() : null, trip_info: trip.info || tripLabel(trip, 'vi'), ip,
    contact_pref: contactPref, unit_price: trip.price || null, rate,
  };
  for (let i = 0; i < 5; i++) {
    b.code = newCode();
    try {
      await env.DB.prepare(`INSERT INTO bookings (code, trip_id, travel_date, seats, customer_name, customer_phone, customer_email, note, total_price, status, lang, pickup, phone_norm, email_norm, trip_info, ip, contact_pref, invoice_usd)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(b.code, b.trip_id, b.travel_date, b.seats, b.customer_name, b.customer_phone, b.customer_email, b.note, b.total_price, b.status, b.lang, b.pickup, b.phone_norm, b.email_norm, b.trip_info, b.ip, b.contact_pref, b.invoice_usd).run();
      break;
    } catch (e) {
      if (!String(e.message || e).includes('UNIQUE') || i === 4) throw e;
    }
  }
  ctx?.waitUntil(notifyNewBooking(env, b).catch((e) => console.error('Thư báo đặt vé lỗi', e)));
  return json({ code: b.code });
}

// ---- POST /api/booking/lookup ----
export async function lookupBooking(request, env) {
  const bad = sameOriginPost(request);
  if (bad) return bad;
  let form;
  try { form = await request.formData(); } catch { return json({ error: 'err' }, 400); }
  const lang = pickLangCode(String(form.get('lang') || 'en'));
  const code = String(form.get('code') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const contact = String(form.get('contact') || '').trim().slice(0, 120);
  if (!code || !contact) return json({ error: 'notFound' }, 404);
  if ((await hits(env, 'lookup', clientIp(request), 15)) > 20) return json({ error: 'tooMany' }, 429);
  const b = await env.DB.prepare('SELECT * FROM bookings WHERE code = ?').bind(code).first();
  const match = b && (contact.includes('@')
    ? b.email_norm && b.email_norm === contact.toLowerCase()
    : phoneNorm(contact).length >= 8 && b.phone_norm === phoneNorm(contact));
  if (!match) return json({ error: 'notFound' }, 404);
  const trip = realTripId(b) ? await env.DB.prepare(TRIP_SQL).bind(b.trip_id).first() : null;
  const rate = await usdRate(env);
  return json({
    booking: {
      code: b.code, status: STATUS[b.status] || 'pending',
      trip: trip ? tripLabel(trip, lang) : tripInfoForCustomer(b), date: formatDate(b.travel_date, lang), seats: b.seats,
      pickup: b.pickup || '', total: (() => { const c = invoiceCents(b, rate); return c ? formatUsd(c, lang) : ''; })(), admin_note: b.admin_note || '',
      payBy: deadlineText(b, lang, CONTENT[lang]?.lookup || CONTENT.en.lookup),
    },
  });
}
