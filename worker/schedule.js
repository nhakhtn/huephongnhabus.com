// Chuyến theo ngày cho trang khách (trang chủ, trang chiều xe, /api/trips).
// Nguồn chính: chuyến Vexere của ngày được chọn (bảng vexere_trips, xem worker/vexere.js).
// Chiều nào ngày đó không có chuyến Vexere (chưa có file, D1 trống) thì dùng lịch chạy hằng ngày nhập ở /admin/ (bảng trips).
// Hôm nay: chỉ hiện chuyến chưa chạy (giờ đi sau giờ hiện tại ở Việt Nam).
import { getVexereTrips } from './vexere.js';
import { placeName, placeLabel } from '../src/shared/places.js';
import { toUsd, localName, ui } from '../src/i18n/ui.js';
import { tripList, filterOptions, priceOrContact } from '../src/shared/render.js';

import site from '../src/data/site.json';
import routesJson from '../src/data/routes.json';
import routesDevJson from '../src/data/routes-dev.json';

// Mã tuyến của trang -> chiều trong vexere_trips: bỏ gạch trong mã điểm, vd hue-phong-nha -> hue-phongnha,
// phong-nha-ninh-binh -> phongnha-ninhbinh (khớp DIRECTIONS trong scripts/huephongnha.py).
export const dirOf = (from, to) => `${from.replace(/-/g, '')}-${to.replace(/-/g, '')}`;
// Tuyến trên trang thật (routes.json) và tuyến đang phát triển (routes-dev.json, chỉ ở /dangphattrien/)
export const ROUTE_DIR = Object.fromEntries([...routesJson, ...routesDevJson].map((r) => [r.id, dirOf(r.from, r.to)]));
// Tuyến chính Huế ⇄ Phong Nha (trang chủ, trang loại xe, menu).
export const MAIN_ROUTES = site.featuredRoutes;
// Điều kiện SQL bỏ tuyến đang phát triển (cho quản trị trang thật /admin/ giữ như cũ). Mã tuyến chỉ có chữ thường, số, gạch.
export const DEV_ROUTE_IDS = routesDevJson.map((r) => r.id);
export const DEV_ROUTE_SQL = DEV_ROUTE_IDS.length ? `r.id NOT IN (${DEV_ROUTE_IDS.map((id) => `'${id.replace(/[^a-z0-9-]/g, '')}'`).join(', ')})` : '1';
/** Mã tuyến chính có trong D1. */
export const mainIds = (live) => MAIN_ROUTES.filter((id) => live.routes.has(id));
export const MAX_DAYS = 180; // khớp hạn đặt vé trong worker/booking.js

const vnClock = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString();
export const vnToday = () => vnClock().slice(0, 10);
export const vnTimeNow = () => vnClock().slice(11, 16);
export const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Ngày khách chọn (?date=YYYY-MM-DD), hợp lệ trong khoảng hôm nay .. hôm nay + 180 ngày; khác thì hôm nay. */
export function pickDate(asked) {
  const today = vnToday();
  return typeof asked === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked >= today && asked <= addDays(today, MAX_DAYS) ? asked : today;
}

// Tên gọn để so tên nhà xe Vexere với nhà xe trên trang: bỏ dấu, "nhà xe", "(mẫu)", ký tự lạ
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
  .replace(/\(mau\)/g, '').replace(/^\s*nha xe\s+/, '').replace(/[^a-z0-9]/g, '');

/** Nhà xe trên trang (bảng operators) khớp tên nhà xe Vexere. Bỏ qua nhà xe mẫu. */
export function matchOperator(name, operators) {
  const n = norm(name);
  if (n.length < 3) return null;
  let best = null;
  for (const o of operators || []) {
    if (o.id === 'vexere' || /\(mẫu\)/i.test(o.name || '')) continue;
    const m = norm(o.name);
    if (m.length < 3) continue;
    if (m === n) return o;
    if (!best && Math.min(m.length, n.length) >= 4 && (n.startsWith(m) || m.startsWith(n))) best = o;
  }
  return best;
}

// Loại xe Vexere (chữ tự do) -> loại xe trên trang để có tên dịch sẵn và lọc được; không đoán được thì giữ chữ gốc
function busTypeOf(raw, types, lang) {
  const n = norm(raw);
  const pick = (id) => { const b = (types || []).find((x) => x.id === id); return b ? { id: b.id, name: localName(b.name, b.names, lang) } : null; };
  let hit = null;
  if (n.includes('phong') || n.includes('cabin')) hit = pick(/wc|vesinh|toilet/.test(n) ? 'limo-giuong-phong-wc' : 'limo-giuong-phong');
  else if (/limo/.test(n) && (/ghe|seat/.test(n) || /\d+cho/.test(n)) && !/giuong/.test(n)) hit = pick('limo-ghe-ngoi'); // "VIP Limousine 9 chỗ"
  else if (/giuong|sleeper/.test(n) && !/ghe/.test(n)) hit = pick('limo-giuong'); // "Limousine giường 24 chỗ"
  if (hit) return hit;
  return raw ? { id: `vx-${n.slice(0, 40)}`, name: raw } : { id: 'vx', name: '' };
}

const photoOf = (o) => (!o?.cover_key ? null : o.cover_key.startsWith('/') ? o.cover_key : `/media/${o.cover_key.split('/').map(encodeURIComponent).join('/')}`);
const mins = (hhmm) => (hhmm ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) : null);
const hhmmOf = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Một dòng vexere_trips -> chuyến dạng thẻ (giống live.tripsOf). Trả null nếu phải ẩn (hết chỗ, nhà xe đã tắt, thiếu giờ). */
export function vexereView(t, ctx) {
  const { operators, busTypes, rate, lang, route, curated } = ctx;
  if (!t.dep_time || t.status === 'full') return null;
  // Chuyến Vexere không có giờ chạy thật (mã chuyến ghi "--:--", giờ hiện ra kiểu 20:01): bỏ, tránh khách đặt nhầm giờ
  if (String(t.trip_key || '').includes('--:--')) return null;
  const op = matchOperator(t.company_name, operators);
  if (op && !op.active) return null; // nhà xe đã tắt trong /admin/
  const bt = busTypeOf(t.vehicle_type, busTypes, lang);
  const dep = mins(t.dep_time);
  // Giờ đến: Vexere có thì dùng; không có thì ước theo chuyến cùng nhà xe cùng giờ trên trang, hoặc thời gian tuyến
  let arrival = t.arr_time, approx = false, duration = null;
  if (arrival) {
    duration = (mins(arrival) - dep + 1440) % 1440 || null;
  } else {
    const same = op && curated.find((c) => c.operatorId === op.id && c.departure === t.dep_time);
    duration = same?.durationMinutes || route?.duration_minutes || null;
    if (duration) { arrival = hhmmOf(dep + duration); approx = true; }
  }
  const seats = t.estimated || t.status === 'calling' ? null : t.available_seats;
  return {
    id: `vx:${t.trip_key}`,
    source: 'vexere',
    date: t.travel_date,
    operatorId: op ? op.id : `vx-${t.company_id || norm(t.company_name)}`,
    operatorName: op?.name || t.company_name || '',
    rating: op?.rating || null,
    photo: photoOf(op),
    busType: bt.id,
    busTypeName: bt.name,
    vehicleRaw: t.vehicle_type || '',
    departure: t.dep_time,
    arrival,
    arrivalApprox: approx,
    arrivesNextDay: !!arrival && mins(arrival) < dep,
    durationMinutes: duration,
    price: toUsd(t.price, rate) || null,
    priceVnd: t.price || null,
    // Tên điểm tiếng Việt có nhãn văn phòng: khoá điểm trên bản đồ (worker/map.js)
    pickupVi: placeLabel(t.pickup_name || '', op?.id, op?.name, t.company_name),
    dropoffVi: placeLabel(t.dropoff_name || '', op?.id, op?.name, t.company_name),
    pickup: placeName(t.pickup_name || '', lang, op?.id, op?.name, t.company_name),
    dropoff: placeName(t.dropoff_name || '', lang, op?.id, op?.name, t.company_name),
    seatsLeft: typeof seats === 'number' ? seats : null,
    estimated: !!t.estimated,
  };
}

/**
 * Chuyến của một chiều trong một ngày.
 * all: mọi chuyến của ngày (đếm, giá thấp nhất); upcoming: chuyến còn chạy (hôm nay bỏ chuyến đã qua giờ).
 * source: 'vexere' hoặc 'timetable' (lịch chạy hằng ngày trên trang).
 */
export async function tripsForDate(db, live, routeId, date, lang) {
  const route = (live.allRoutes || live.routes).get(routeId);
  const curated = live.tripsOf(routeId, lang);
  let source = 'timetable', estimated = false, all = curated.map((t) => ({ ...t, date }));
  const dir = ROUTE_DIR[routeId];
  if (dir) {
    try {
      const v = await getVexereTrips(db, dir, date);
      const ctx = { operators: live.operators, busTypes: live.busTypes, rate: live.usdRate, lang, route, curated };
      const list = v.trips.map((t) => vexereView(t, ctx)).filter(Boolean);
      if (list.length) { all = list; source = 'vexere'; estimated = v.estimated; }
    } catch (err) {
      console.error('Không đọc được chuyến Vexere, dùng lịch chạy trên trang', err);
    }
  }
  all.sort((a, b) => a.departure.localeCompare(b.departure) || (a.price || 1e9) - (b.price || 1e9));
  const today = vnToday();
  const now = vnTimeNow();
  const upcoming = date === today ? all.filter((t) => t.departure > now) : all;
  return { routeId, date, source, estimated, all, upcoming, isToday: date === today };
}

/**
 * Chuyến theo ngày của mọi tuyến (Map routeId -> kết quả tripsForDate).
 * dayList: danh sách dùng cho số liệu "mỗi ngày" (số chuyến, số nhà xe, chuyến sớm nhất). Hôm nay Vexere đã bỏ
 * các chuyến chạy rồi nên danh sách hôm nay thiếu; khi đó lấy danh sách ngày mai cho số liệu cả ngày.
 */
export async function scheduleFor(db, live, date, lang, only = null) {
  // only: chỉ tính các tuyến này (trang chỉ cần vài tuyến, tránh đọc D1 cho cả 18 chiều)
  // only có thể có tuyến đang phát triển (trang /dangphattrien/); không có only thì chỉ tuyến trang thật
  const ids = only ? only.filter((id) => (live.allRoutes || live.routes).has(id)) : [...live.routes.keys()];
  const out = await Promise.all(ids.map((id) => tripsForDate(db, live, id, date, lang)));
  if (date === vnToday()) {
    const next = await Promise.all(ids.map((id) => tripsForDate(db, live, id, addDays(date, 1), lang).catch(() => null)));
    out.forEach((s, i) => { s.dayList = next[i]?.all?.length > s.all.length ? next[i].all : s.all; });
  } else out.forEach((s) => { s.dayList = s.all; });
  return new Map(out.map((s) => [s.routeId, s]));
}

/** Danh sách cho số liệu "mỗi ngày" của một chiều (xem scheduleFor). */
export const dayListOf = (s) => s?.dayList || s?.all || [];

/** Chữ khi danh sách trống: hôm nay hết chuyến thì mời chọn ngày khác. */
export const emptyTextOf = (s, lang) => (s.isToday && s.all.length ? ui(lang).noMoreToday : null);

/** HTML danh sách chuyến cho một chiều (limit: số chuyến tối đa, trang chủ 8). */
export const listHtml = (s, lang, side, limit = 0) => tripList(limit ? s.upcoming.slice(0, limit) : s.upcoming, lang, side, emptyTextOf(s, lang));

/** Phần trả về của /api/trips cho một chiều. */
export function apiPart(s, lang, side, limit) {
  return {
    date: s.date,
    source: s.source,
    estimated: s.estimated,
    html: listHtml(s, lang, side, limit),
    count: dayListOf(s).length,
    upcoming: s.upcoming.length,
    minPrice: priceOrContact(s.all, lang),
    firstDep: dayListOf(s)[0]?.departure || '--:--',
    opCount: new Set(dayListOf(s).map((t) => t.operatorId)).size,
    opOptions: filterOptions(s.upcoming, 'operatorId', 'operatorName', lang),
    typeOptions: filterOptions(s.upcoming, 'busType', 'busTypeName', lang),
  };
}
