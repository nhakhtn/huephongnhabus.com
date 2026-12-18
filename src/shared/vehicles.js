// Trang theo loại xe (xe giường nằm, xe limousine) tuyến Huế ⇄ Phong Nha.
// Dùng chung cho Astro (bản build) và Worker (điền số liệu thật của ngày đang xem).
// Thêm loại xe mới (xe riêng, xe cào cào...): thêm mã vào VEHICLE_KINDS, quy tắc nhận biết vào kindsOf,
// địa chỉ vào VEHICLES trong src/i18n/langs.js và nội dung vào src/i18n/vehicles/<mã>.json.
import { esc, formatPrice, formatDuration } from './render.js';
import { routeStats, longDate, faqJsonLd } from './quickfacts.js';
import { formatVnd } from '../i18n/ui.js';

export const VEHICLE_KINDS = ['sleeper', 'limousine'];

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

/**
 * Loại xe của một chuyến, đọc từ tên loại xe gốc (Vexere ghi "Limousine 22 phòng", "VIP Limousine 9 chỗ"...)
 * hoặc mã loại xe trên trang (limo-giuong-phong, limo-ghe-ngoi...).
 * sleeper: có giường nằm (giường, phòng, cabin); limousine: nhà xe gọi là limousine.
 */
export function kindsOf(t) {
  const raw = plain(t.vehicleRaw || t.busType || t.busTypeName);
  return {
    sleeper: /giuong|phong|cabin|sleeper|berth|\bnam\b/.test(raw),
    limousine: /limo/.test(raw),
  };
}
export const isKind = (t, kind) => !!kindsOf(t)[kind];

/** Bản lọc theo loại xe của kết quả tripsForDate (worker/schedule.js): giữ nguyên ngày, nguồn */
export const filterSched = (s, kind) => (s ? { ...s, all: s.all.filter((t) => isKind(t, kind)), upcoming: s.upcoming.filter((t) => isKind(t, kind)) } : s);

const range = (a, b, fmt) => (a == null ? '' : a === b || b == null ? fmt(a) : `${fmt(a)} – ${fmt(b)}`);

/** Số liệu ở đầu trang (mọi chuyến của ngày, cả hai chiều): giá, số chuyến, số nhà xe, thời gian đi */
export function vehicleFacts(trips, lang, contactText) {
  const s = routeStats(trips, null);
  const usd = range(s.minUsd, s.maxUsd, (n) => formatPrice(n, lang));
  const vnd = lang === 'vi' && s.minVnd ? ` (${range(s.minVnd, s.maxVnd, formatVnd)})` : '';
  return {
    price: usd ? usd + vnd : contactText,
    trips: String(s.n),
    ops: String(s.ops),
    dur: s.durMin ? range(s.durMin, s.durMax, (m) => formatDuration(m, lang)) : '–',
  };
}

/** Bảng nhà xe: tên, loại xe, giá thấp nhất, số chuyến trong ngày (cả hai chiều) */
export function opsTableHtml(trips, lang, V) {
  const by = new Map();
  for (const t of trips) {
    const k = t.operatorId || t.operatorName;
    if (!by.has(k)) by.set(k, { name: t.operatorName, types: new Set(), prices: [], n: 0 });
    const o = by.get(k);
    o.n++;
    if (t.busTypeName) o.types.add(t.busTypeName);
    if (t.price > 0) o.prices.push(t.price);
  }
  const rows = [...by.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  if (!rows.length) return `<p class="muted">${esc(V.ui.noTrips)}</p>`;
  const th = V.ui.opTh.map((h) => `<th>${esc(h)}</th>`).join('');
  const tr = rows.map((o) => `<tr><td>${esc(o.name)}</td><td>${esc([...o.types].join(', '))}</td><td>${esc(o.prices.length ? formatPrice(Math.min(...o.prices), lang) : V.ui.contact)}</td><td>${o.n}</td></tr>`).join('');
  return `<div class="table-wrap"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
}

const topNames = (names, max = 8) => {
  const count = new Map();
  // Gộp tên chỉ khác đuôi "đón tận nơi", "trả tận nơi" hay khoảng trắng
  const clean = (n) => String(n || '').replace(/,?\s*(đón|trả)\s+tận\s+nơi\s*$/i, '').replace(/\s+/g, ' ').trim();
  for (const raw of names) { const n = clean(raw); if (n) count.set(n, (count.get(n) || 0) + 1); }
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([n]) => n);
};

/**
 * Điểm đón, trả ở Huế và ở Phong Nha.
 * toPn, toHue: chuyến Huế → Phong Nha và Phong Nha → Huế của ngày đang xem
 */
export function stopsHtml(toPn, toHue, V, names) {
  const hue = topNames([...toPn.map((t) => t.pickup), ...toHue.map((t) => t.dropoff)]);
  const pn = topNames([...toPn.map((t) => t.dropoff), ...toHue.map((t) => t.pickup)]);
  if (!hue.length && !pn.length) return `<p class="muted">${esc(V.ui.noTrips)}</p>`;
  const col = (label, list) => `<div><h3>${esc(label)}</h3><ul>${list.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`;
  return `<div class="vehicle-stops">${col(V.ui.stopsIn.replace('{city}', names.hue), hue)}${col(V.ui.stopsIn.replace('{city}', names.pn), pn)}</div>`;
}

const fillVars = (str, vars) => String(str || '').replace(/\{([a-z]+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Câu hỏi nhanh có số liệu của ngày đang xem cho loại xe này (giá, giờ chạy, thời gian đi).
 * Bản build không có ngày: chỉ trả câu thời gian đi nếu có số liệu.
 */
export function vehicleQuick(trips, date, lang, V, kind, names) {
  const s = routeStats(trips, null);
  const item = V.items[kind];
  const vars = { kind: item.short, hue: names.hue, pn: names.pn, date: longDate(date, lang), n: s.n, ops: s.ops, first: s.first, last: s.last };
  const out = [];
  if (date) {
    if (s.minUsd) {
      const vnd = lang === 'vi' && s.minVnd ? ` (${range(s.minVnd, s.maxVnd, formatVnd)})` : '';
      out.push({ q: cap(fillVars(V.ui.qPrice, vars)), a: fillVars(V.ui.aPrice, { ...vars, price: range(s.minUsd, s.maxUsd, (n) => formatPrice(n, lang)) + vnd }) });
      out.push({ q: cap(fillVars(V.ui.qTimes, vars)), a: fillVars(V.ui.aTimes, vars) });
    } else {
      out.push({ q: cap(fillVars(V.ui.qPrice, vars)), a: fillVars(V.ui.aNone, vars) });
    }
  }
  if (s.durMin) out.push({ q: cap(fillVars(V.ui.qDur, vars)), a: fillVars(V.ui.aDur, { ...vars, dur: range(s.durMin, s.durMax, (m) => formatDuration(m, lang)) }) });
  return out;
}

export const quickHtml = (items) => items.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');

/** Câu hỏi cố định của trang (trong src/i18n/vehicles/<mã>.json), bỏ thẻ HTML cho dữ liệu có cấu trúc */
export const staticFaq = (V, kind) => (V.items[kind].faq || []).map((f) => ({ q: f[0], a: String(f[1]).replace(/<[^>]+>/g, '') }));

/** Dữ liệu có cấu trúc: đường dẫn, câu hỏi thường gặp, tối đa 10 chuyến mỗi chiều (đặt chỗ ở trang chiều xe) */
export function vehicleJsonLd({ siteUrl, homeUrl, homeLabel, pageUrl, label, faq, lang, tripLd }) {
  return [
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: homeLabel, item: siteUrl + homeUrl },
        { '@type': 'ListItem', position: 2, name: label, item: pageUrl },
      ],
    },
    ...(faq.length ? [faqJsonLd(faq, lang)] : []),
    ...tripLd,
  ];
}
