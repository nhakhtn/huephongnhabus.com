// Phần dành cho AI (ChatGPT, Gemini, Claude...): đọc trang và đặt chỗ thay khách.
// - /llms.txt        : tóm tắt trang bằng chữ trơn (tuyến, thời gian, giá 7 ngày tới, cách đặt, liên kết), số liệu lấy từ D1
// - /openapi.json    : mô tả API cho trợ lý AI
// - GET  /api/v1/trips    : chuyến theo ngày (JSON), ai cũng gọi được
// - POST /api/v1/bookings : gửi yêu cầu đặt chỗ (JSON), đi đúng luồng của hộp đặt chỗ trên trang (worker/booking.js):
//   đơn "Chờ duyệt", nhân viên kiểm chỗ với nhà xe, liên hệ khách, gửi hóa đơn PayPal. Không thanh toán qua API.
//   Chặn lạm dụng như form: tối đa 5 đơn/giờ mỗi IP, trang web khác không gửi được từ trình duyệt (kiểm Origin).
import site from '../src/data/site.json';
import { loadLive, faqFor, plainFaq, CONTENT } from './live.js';
import { scheduleFor, pickDate, vnToday, addDays, MAX_DAYS, mainIds } from './schedule.js';
import routesJson from '../src/data/routes.json';
import { createBooking, CONTACT_PREFS } from './booking.js';
import { pageUrl, CODES, LANGS, GUIDES, VEHICLES } from '../src/i18n/langs.js';
import { vehicleText } from '../src/i18n/vehicles.js';
import { isKind } from '../src/shared/vehicles.js';
import guidesEn from '../src/i18n/guides/en.json';
import { cityName } from '../src/i18n/ui.js';
import { routeStats } from '../src/shared/quickfacts.js';
import { bookableOnline, OFFICE_LEAD } from '../src/shared/booking-window.js';

const API_HEADERS = { 'access-control-allow-origin': '*', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const apiJson = (data, status = 200, extra = {}) => Response.json(data, { status, headers: { ...API_HEADERS, ...extra } });
const hm = (m) => `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
const usd = (n) => (n ? `US$${n}` : '');
const realPhone = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 8 && d.replace(/[^0]/g, '').length < 7 ? String(v).trim() : ''; };
const routeNames = (r, lang) => ({ from: cityName(r.from_city, r.from_name, lang), to: cityName(r.to_city, r.to_name, lang) });

// ---- GET /api/v1/trips?date=YYYY-MM-DD&route=hue-phong-nha&lang=en ----
export async function tripsV1(request, url, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...API_HEADERS, 'access-control-allow-methods': 'GET', 'access-control-allow-headers': 'content-type' } });
  if (request.method !== 'GET') return apiJson({ ok: false, error: 'method_not_allowed' }, 405);
  const lang = CODES.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en';
  const asked = url.searchParams.get('date');
  const date = pickDate(asked);
  if (asked && asked !== date) return apiJson({ ok: false, error: 'bad_date', message: `date must be YYYY-MM-DD between ${vnToday()} and ${addDays(vnToday(), MAX_DAYS)} (Vietnam time)` }, 400);
  const live = await loadLive(env.DB);
  const want = url.searchParams.get('route');
  if (want && !live.routes.has(want)) return apiJson({ ok: false, error: 'bad_route', routes: [...live.routes.keys()] }, 400);
  const ids = want ? [want] : [...live.routes.keys()];
  const sched = await scheduleFor(env.DB, live, date, lang, ids);
  const routes = ids.map((id) => {
    const r = live.routes.get(id), s = sched.get(id), n = routeNames(r, lang);
    const page = site.url + pageUrl('route', lang, id);
    return {
      id, from: n.from, to: n.to, distance_km: r.distance_km, page_url: page,
      schedule_estimated: !!s.estimated,
      trips: s.upcoming.map((t) => ({
        id: t.id,
        operator: t.operatorName,
        bus_type: t.busTypeName || null,
        departure: t.departure,
        arrival: t.arrival || null,
        arrival_estimated: !!t.arrivalApprox,
        arrives_next_day: !!t.arrivesNextDay,
        duration_minutes: t.durationMinutes || null,
        price_usd: t.price || null,
        pickup: t.pickup || null,
        dropoff: t.dropoff || null,
        seats_left: t.seatsLeft ?? null,
        bookable_online: bookableOnline(date, t.departure),
        book_url: `${page}?date=${date}&trip=${encodeURIComponent(t.id)}`,
      })),
    };
  });
  return apiJson({
    ok: true, date, timezone: 'Asia/Ho_Chi_Minh', currency: 'USD',
    notes: [
      'Times are local Vietnam time (UTC+7). Today only lists departures that have not left yet.',
      'price_usd is the price per seat shown on the site; no booking or PayPal fee is added.',
      'schedule_estimated=true means the date is beyond the live timetable and uses the latest known timetable; seats are unknown.',
      'To book, POST /api/v1/bookings with a trip id and date, or open book_url.',
      `bookable_online=false means the bus leaves too soon for staff to confirm a seat (our office works 06:00-22:00 Vietnam time and needs about ${OFFICE_LEAD / 60} office hours). Ask the traveller to message us on WhatsApp/Zalo or call instead.`,
      'seats must not be more than seats_left when seats_left is given.',
    ],
    routes,
  });
}

// ---- POST /api/v1/bookings (JSON) ----
const ERRORS = {
  missing: 'Required: trip_id, date, seats (1-20), name, phone, email.',
  badDate: 'date must be YYYY-MM-DD, today or later (Vietnam time), up to 180 days ahead, and the departure must not have left.',
  badPhone: 'phone is not valid. Use the traveller\'s own number with country code, e.g. +44 7700 900123.',
  badEmail: 'email is not valid.',
  tooMany: 'Too many booking requests from this address or for this traveller in the last hour. Try again later or contact us.',
  tooLate: 'This bus leaves too soon to book online (bookable_online=false). Ask the traveller to message us on WhatsApp/Zalo or call.',
  noSeats: 'Not enough seats left on this bus. Lower seats to seats_left or choose another trip.',
  err: 'Unknown trip_id for this date. Get current trip ids from GET /api/v1/trips?date=YYYY-MM-DD.',
};

export async function bookingsV1(request, env, ctx) {
  if (request.method !== 'POST') return apiJson({ ok: false, error: 'method_not_allowed' }, 405);
  let body;
  try { body = await request.json(); } catch { return apiJson({ ok: false, error: 'bad_json', message: 'Send a JSON object.' }, 400); }
  if (!body || typeof body !== 'object') return apiJson({ ok: false, error: 'bad_json', message: 'Send a JSON object.' }, 400);
  const lang = CODES.includes(body.lang) ? body.lang : 'en';
  const fields = {
    trip: body.trip_id, date: body.date, seats: body.seats, name: body.name, phone: body.phone, email: body.email,
    pickup: body.pickup_address, contact: CONTACT_PREFS.includes(body.contact_channel) ? body.contact_channel : '', note: body.note, lang,
  };
  const form = { get: (k) => (fields[k] == null ? null : String(fields[k])) };
  const res = await createBooking(request, env, ctx, form, '[Đặt qua API cho trợ lý AI]');
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.code) {
    return apiJson({
      ok: true, code: data.code, status: 'pending',
      lookup_url: site.url + pageUrl('lookup', lang) + '?code=' + encodeURIComponent(data.code),
      next_steps: `This is a reservation request, not a paid ticket. Our staff check the seat with the bus company and contact the traveller (by ${fields.contact || (lang === 'vi' ? 'zalo' : 'whatsapp')} or email). Once confirmed, we email a PayPal invoice in US dollars; the seat is held for ${site.holdHours} hours after the invoice is sent. Keep the booking code to check the status.`,
    }, 201);
  }
  if (res.status === 403) return apiJson({ ok: false, error: 'forbidden_origin', message: 'Requests from other websites\' pages are not accepted. Call the API from a server, or use the booking form on the site.' }, 403);
  const err = data.error || 'err';
  return apiJson({ ok: false, error: err, message: ERRORS[err] || ERRORS.err, ...(data.seatsLeft != null ? { seats_left: data.seatsLeft } : {}) }, res.status === 200 ? 400 : res.status);
}

// ---- /openapi.json ----
export function openApi() {
  const spec = {
    openapi: '3.1.0',
    info: {
      title: `${site.name} API`,
      version: '1.0.0',
      description: 'Bus timetable and seat reservation requests in central Vietnam: Hue ⇄ Phong Nha, and Hoi An, Da Nang, Hue, Phong Nha ⇄ Ninh Binh. A booking is a request: staff confirm the seat and email a PayPal invoice. Only send a booking the traveller asked for, with their own contact details.',
    },
    servers: [{ url: site.url }],
    paths: {
      '/api/v1/trips': {
        get: {
          operationId: 'listTrips',
          summary: 'Departures for one date (all routes unless route is given)',
          parameters: [
            { name: 'date', in: 'query', schema: { type: 'string', format: 'date' }, description: 'YYYY-MM-DD, Vietnam time. Default today. Up to 180 days ahead.' },
            { name: 'route', in: 'query', schema: { type: 'string', enum: routesJson.map((r) => r.id) }, description: 'Route id <from>-<to>, e.g. hue-phong-nha, phong-nha-hoi-an, hue-ninh-binh. Omit for all routes.' },
            { name: 'lang', in: 'query', schema: { type: 'string', enum: LANGS.map((l) => l.code), default: 'en' }, description: 'Language for names and page links.' },
          ],
          responses: { 200: { description: 'Trips by route. Each trip has id, operator, bus_type, departure, arrival, price_usd, pickup, dropoff, seats_left, bookable_online, book_url. Only book trips with bookable_online=true.' } },
        },
      },
      '/api/v1/bookings': {
        post: {
          operationId: 'createBookingRequest',
          summary: 'Send a seat reservation request for a traveller',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['trip_id', 'date', 'seats', 'name', 'phone', 'email'],
                  properties: {
                    trip_id: { type: 'string', description: 'id of a trip from GET /api/v1/trips for the same date' },
                    date: { type: 'string', format: 'date', description: 'Travel date, YYYY-MM-DD' },
                    seats: { type: 'integer', minimum: 1, maximum: 20 },
                    name: { type: 'string', maxLength: 100, description: 'Traveller full name' },
                    phone: { type: 'string', maxLength: 25, description: 'Traveller phone with country code' },
                    email: { type: 'string', format: 'email', maxLength: 120, description: 'Traveller email; the PayPal invoice is sent here' },
                    pickup_address: { type: 'string', maxLength: 200, description: 'Hotel or address in Hue for pick-up (Hue → Phong Nha) or drop-off (Phong Nha → Hue)' },
                    contact_channel: { type: 'string', enum: CONTACT_PREFS, description: 'How the traveller wants to be contacted' },
                    note: { type: 'string', maxLength: 1000 },
                    lang: { type: 'string', enum: LANGS.map((l) => l.code), default: 'en', description: 'Language for emails to the traveller' },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'Request received: { ok, code, status: "pending", lookup_url, next_steps }' },
            400: { description: '{ ok: false, error, message }. error is one of missing, badDate, badPhone, badEmail, tooLate (bus leaves too soon), noSeats (also returns seats_left), err (unknown trip_id).' },
            429: { description: 'Too many requests from this address or for this traveller' },
          },
        },
      },
    },
  };
  return Response.json(spec, { headers: { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' } });
}

// ---- /llms.txt ----
export async function llmsTxt(env) {
  const live = await loadLive(env.DB);
  const today = vnToday();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  // Tuyến chính Huế ⇄ Phong Nha: 7 ngày tới; tuyến khác: 3 ngày tới (đỡ đọc D1)
  const main = mainIds(live);
  const others = [...live.routes.keys()].filter((id) => !main.includes(id));
  const scheds = await Promise.all(days.map((d, i) => scheduleFor(env.DB, live, d, 'en', i < 3 ? [...main, ...others] : main)));
  const ids = main;
  const cts = live.contacts;
  const L = [];
  const url = (key, id = '', lang = 'en') => site.url + pageUrl(key, lang, id);

  L.push(`# ${site.name} (${new URL(site.url).host})`, '');
  L.push(`> Bus ticket site for central Vietnam. Main route: Hue ⇄ Phong Nha (Phong Nha – Ke Bang National Park, Quang Binh province). Also buses between Hoi An, Da Nang, Hue, Phong Nha and Ninh Binh. It lists departure times, bus types and fares of all bus companies on one page and takes seat reservation requests. Pages in ${LANGS.length} languages.`, '');
  if (live.settings.notice_en) L.push(`Notice on the site: ${live.settings.notice_en}`, '');

  L.push(`## Hue ⇄ Phong Nha (next 7 days from ${today}, from the site's live timetable)`, '');
  const opsAll = new Set();
  for (const id of ids) {
    const r = live.routes.get(id), n = routeNames(r, 'en');
    const lists = scheds.map((s) => s.get(id)?.all || []);
    const all = lists.flat();
    const st = routeStats(all, { distanceKm: r.distance_km, durationMinutes: r.duration_minutes });
    const counts = scheds.map((s) => (s.get(id)?.dayList || s.get(id)?.all || []).length).filter((x) => x > 0);
    for (const t of all) if (t.operatorName) opsAll.add(t.operatorName);
    const parts = [`about ${r.distance_km} km`];
    if (st.durMedian) parts.push(`usually about ${hm(st.durMedian)}${st.durMin && st.durMax && st.durMax - st.durMin >= 30 ? ` (${hm(st.durMin)} to ${hm(st.durMax)} depending on the bus)` : ''}`);
    if (counts.length) {
      const lo = Math.min(...counts), hi = Math.max(...counts);
      parts.push(`${lo === hi ? lo : `${lo}–${hi}`} departure${hi === 1 ? '' : 's'} a day by ${st.ops} bus compan${st.ops === 1 ? 'y' : 'ies'}, earliest ${st.first}, latest ${st.last}`);
    }
    if (st.minUsd) parts.push(`fares ${usd(st.minUsd)}${st.maxUsd !== st.minUsd ? `–${usd(st.maxUsd)}` : ''} per person`);
    L.push(`- ${n.from} → ${n.to}: ${parts.join('; ')}. Page: ${url('route', id)}`);
  }
  if (opsAll.size) L.push(`- Bus companies on this route: ${[...opsAll].sort().join(', ')}.`);
  L.push('');

  // Tuyến khác (Hội An, Đà Nẵng, Huế, Phong Nha ⇄ Ninh Bình): số liệu 3 ngày tới
  if (others.length) {
    L.push(`## Other routes (next 3 days from ${today})`, '');
    for (const id of others) {
      const r = live.routes.get(id), n = routeNames(r, 'en');
      const all = scheds.slice(0, 3).flatMap((s) => s.get(id)?.all || []);
      const st = routeStats(all, { distanceKm: r.distance_km, durationMinutes: r.duration_minutes });
      const counts = scheds.slice(0, 3).map((s) => (s.get(id)?.dayList || s.get(id)?.all || []).length).filter((x) => x > 0);
      const parts = [`about ${r.distance_km} km`];
      if (st.durMedian) parts.push(`usually about ${hm(st.durMedian)}`);
      if (counts.length) parts.push(`${Math.min(...counts) === Math.max(...counts) ? counts[0] : `${Math.min(...counts)}–${Math.max(...counts)}`} departure${Math.max(...counts) === 1 ? '' : 's'} a day by ${st.ops} bus compan${st.ops === 1 ? 'y' : 'ies'}, earliest ${st.first}, latest ${st.last}`);
      else parts.push('no departures listed in the next 3 days, ask us');
      if (st.minUsd) parts.push(`fares ${usd(st.minUsd)}${st.maxUsd !== st.minUsd ? `–${usd(st.maxUsd)}` : ''} per person`);
      L.push(`- ${n.from} → ${n.to}: ${parts.join('; ')}. Page: ${url('route', id)}`);
    }
  }
  L.push('- All prices are in US dollars. No booking fee or PayPal fee is added.', '');

  // Theo loại xe (trang riêng cho xe giường nằm, xe limousine): số liệu 7 ngày tới, cả hai chiều
  L.push('## By bus type (both directions, next 7 days)', '');
  const vt = vehicleText('en');
  for (const kind of Object.keys(VEHICLES)) {
    const all = scheds.flatMap((s) => ids.flatMap((id) => (s.get(id)?.all || []).filter((t) => isKind(t, kind))));
    const st = routeStats(all, null);
    const parts = [];
    if (st.n) parts.push(`${st.n} departures by ${st.ops} bus compan${st.ops === 1 ? 'y' : 'ies'}`);
    if (st.minUsd) parts.push(`fares ${usd(st.minUsd)}${st.maxUsd !== st.minUsd ? `–${usd(st.maxUsd)}` : ''} per person`);
    if (st.durMin) parts.push(`${hm(st.durMin)}${st.durMax !== st.durMin ? ` to ${hm(st.durMax)}` : ''} on the road`);
    L.push(`- [${vt.items[kind].h1}](${url('vehicle', kind)}): ${vt.items[kind].card}${parts.length ? ` ${parts.join('; ')}.` : ''}`);
  }
  L.push('');

  L.push('## Questions travellers ask', '');
  const faqs = live.faqs ? faqFor(live.faqs, 'en') : [];
  for (const f of faqs.length ? faqs : plainFaq(CONTENT.en, 'en', cts)) L.push(`### ${f.q}`, '', f.a.replace(/\s*\n\s*/g, ' '), '');

  L.push('## For AI assistants booking for a traveller', '');
  L.push(`- Departures for a date (JSON): GET ${site.url}/api/v1/trips?date=YYYY-MM-DD (optional &route=<from>-<to> such as hue-phong-nha, phong-nha-hoi-an or hue-ninh-binh, &lang=en). Vietnam time, up to ${MAX_DAYS} days ahead.`);
  L.push(`- Reservation request (JSON): POST ${site.url}/api/v1/bookings with trip_id, date, seats, name, phone, email; optional pickup_address (hotel in Hue on Hue ⇄ Phong Nha buses), contact_channel (whatsapp, telegram, zalo, phone, email), note. The answer has a booking code and a link to check it.`);
  L.push(`- Only book trips with bookable_online=true, and no more seats than seats_left. A bus that leaves too soon (our office works 06:00-22:00 Vietnam time and needs about ${OFFICE_LEAD / 60} office hours to confirm) is booked by WhatsApp, Zalo or phone instead.`);
  L.push(`- API description: ${site.url}/openapi.json`);
  L.push(`- In a browser: open ${url('route', ids[0] || 'hue-phong-nha')}?date=YYYY-MM-DD&trip=TRIP_ID&seats=N and the booking form opens with that departure; fill in name, phone, email and send.`);
  L.push(`- A reservation is a request, not a paid ticket: staff confirm the seat with the bus company, contact the traveller, then email a PayPal invoice in USD (seat held ${site.holdHours} hours). Only send a request the traveller asked for, with their own name, phone and email.`);
  L.push(`- Check a booking: ${url('lookup')} (booking code + phone or email).`, '');

  L.push('## Contact', '');
  const phone = realPhone(cts.hotline);
  if (phone) L.push(`- Phone / WhatsApp / Zalo: ${phone}`);
  if (cts.email) L.push(`- Email: ${cts.email}`);
  L.push(`- Contact form: ${url('contact')}`, '');

  L.push('## Travel guides', '');
  for (const id of GUIDES) { const g = guidesEn.items[id]; if (g) L.push(`- [${g.title}](${url('post', id)}): ${g.card}`); }
  L.push('');

  L.push('## Pages', '');
  for (const [key, label] of [['home', 'Home'], ['routes', 'All directions'], ['guide', 'How to book'], ['payment', 'Payment'], ['cancel', 'Changes and cancellations'], ['faq', 'FAQ'], ['guides', 'Travel guides (Hue, Phong Nha, sleeper buses)'], ['about', 'About us']]) L.push(`- [${label}](${url(key)})`);
  L.push('', '## Other languages', '');
  for (const l of LANGS) if (l.code !== 'en') L.push(`- [${l.name}](${url('home', '', l.code)})`);
  L.push('');

  return new Response(L.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
