// Điền số liệu thật từ D1 vào trang tĩnh ngay lúc khách mở trang (dùng HTMLRewriter của Cloudflare).
// Trang tĩnh đánh dấu các chỗ cần điền bằng data-live="...", data-ch/ct/cs (liên hệ). Nếu D1 lỗi, khách vẫn thấy bản tĩnh.
import site from '../src/data/site.json';
import routesDevJson from '../src/data/routes-dev.json';
import { tripList, filterOptions, priceOrContact, routeJsonLd, routeDescription, jsonForScript, esc } from '../src/shared/render.js';
import { parsePath, pageUrl, CODES } from '../src/i18n/langs.js';
import { cityName, localName, toUsd, hueSide, ui } from '../src/i18n/ui.js';
import { listHtml, vnToday, addDays, MAX_DAYS, dayListOf, mainIds } from './schedule.js';
import { contactDefaults, effective, contactHref, contactText } from '../src/shared/contact.js';
import { quickFaq, quickFaqHtml, faqJsonLd, siteJsonLd, routeStats } from '../src/shared/quickfacts.js';
import { VEHICLES } from '../src/i18n/langs.js';
import { placeName, placeLabel } from '../src/shared/places.js';
import { vehicleText } from '../src/i18n/vehicles.js';
import { filterSched, isKind, vehicleFacts, opsTableHtml, stopsHtml, vehicleQuick, quickHtml, staticFaq, vehicleJsonLd } from '../src/shared/vehicles.js';
import en from '../src/i18n/content/en.json';
import vi from '../src/i18n/content/vi.json';
import fr from '../src/i18n/content/fr.json';
import de from '../src/i18n/content/de.json';
import es from '../src/i18n/content/es.json';
import pt from '../src/i18n/content/pt.json';
import zh from '../src/i18n/content/zh.json';
import ja from '../src/i18n/content/ja.json';
import ko from '../src/i18n/content/ko.json';
import th from '../src/i18n/content/th.json';
import ru from '../src/i18n/content/ru.json';

export const CONTENT = { vi, en, fr, de, es, pt, zh, ja, ko, th, ru };
const DEV_ROUTES = new Set(routesDevJson.map((r) => r.id));

export async function loadLive(db) {
  const [settings, trips, routes, operators, busTypes] = await db.batch([
    db.prepare('SELECT key, value FROM settings'),
    db.prepare(`SELECT t.id, t.route_id, t.operator_id, o.name AS op_name, o.rating, o.cover_key, t.bus_type, b.name AS bt_name, b.names AS bt_names,
                       t.departure, t.arrival, t.arrives_next_day, t.duration_minutes, t.price, t.pickup, t.dropoff
                FROM trips t JOIN operators o ON o.id = t.operator_id JOIN bus_types b ON b.id = t.bus_type
                WHERE t.active = 1 AND o.active = 1 ORDER BY t.departure`),
    db.prepare(`SELECT r.id, r.distance_km, r.duration_minutes, r.from_city, r.to_city, f.name AS from_name, d.name AS to_name
                FROM routes r JOIN cities f ON f.id = r.from_city JOIN cities d ON d.id = r.to_city`),
    db.prepare('SELECT id, name, rating, cover_key, active FROM operators'),
    db.prepare('SELECT id, name, names FROM bus_types'),
  ]);
  let faqs = null;
  try {
    faqs = (await db.prepare('SELECT content FROM faqs WHERE active = 1 ORDER BY sort, id').all()).results;
  } catch { /* bảng chưa có thì dùng câu hỏi trong bản tĩnh */ }
  const byRoute = new Map();
  for (const r of trips.results) {
    if (!byRoute.has(r.route_id)) byRoute.set(r.route_id, []);
    byRoute.get(r.route_id).push(r);
  }
  const set = Object.fromEntries(settings.results.map((s) => [s.key, s.value]));
  const rate = Number(set.usd_rate) || site.usdRate;
  let saved = {};
  try { saved = JSON.parse(set.contact || '{}'); } catch { saved = {}; }
  return {
    settings: set,
    usdRate: rate,
    contacts: effective({ ...contactDefaults(site), ...saved }),
    faqs,
    // routes: tuyến trên trang thật (mọi tuyến trong D1 trừ tuyến đang phát triển ở src/data/routes-dev.json). allRoutes: cả tuyến đang phát triển trong D1 (migration 0030),
    // chỉ dùng ở /dangphattrien/ và /api/map, để trang thật, API, llms.txt không đổi khi chưa duyệt.
    routes: new Map(routes.results.filter((r) => !DEV_ROUTES.has(r.id)).map((r) => [r.id, r])),
    allRoutes: new Map(routes.results.map((r) => [r.id, r])),
    operators: operators.results,
    busTypes: busTypes.results,
    tripsOf: (id, lang = 'vi') => (byRoute.get(id) || []).map((r) => ({
      id: r.id, operatorId: r.operator_id, operatorName: r.op_name, rating: r.rating, photo: r.cover_key?.startsWith('/') ? r.cover_key : r.cover_key ? `/media/${r.cover_key.split('/').map(encodeURIComponent).join('/')}` : null, busType: r.bus_type,
      busTypeName: localName(r.bt_name, r.bt_names, lang), vehicleRaw: r.bt_name,
      departure: r.departure, arrival: r.arrival, arrivesNextDay: !!r.arrives_next_day, durationMinutes: r.duration_minutes,
      price: toUsd(r.price, rate), priceVnd: r.price, pickupVi: placeLabel(r.pickup, r.operator_id, r.op_name), dropoffVi: placeLabel(r.dropoff, r.operator_id, r.op_name), pickup: placeName(r.pickup, lang, r.operator_id, r.op_name), dropoff: placeName(r.dropoff, lang, r.operator_id, r.op_name),
    })),
  };
}

// Câu hỏi thường gặp theo ngôn ngữ: thiếu bản dịch thì dùng tiếng Anh, rồi tiếng Việt
export function faqFor(faqs, lang) {
  const out = [];
  for (const row of faqs || []) {
    let c;
    try { c = JSON.parse(row.content); } catch { continue; }
    const item = (c[lang]?.q && c[lang]) || (c.en?.q && c.en) || c.vi;
    if (item?.q) out.push({ q: item.q, a: item.a || '' });
  }
  return out;
}

const faqHtml = (items, openFirst) =>
  items.map((f, i) => `<details${openFirst && i === 0 ? ' open' : ''}><summary>${esc(f.q)}</summary><p>${esc(f.a).replace(/\n/g, '<br>')}</p></details>`).join('');

// Câu hỏi thường gặp trong bản tĩnh (src/i18n/content) dạng chữ trơn cho dữ liệu có cấu trúc, khi D1 chưa có bảng faqs
const siteNameOf = (lang) => (lang === 'vi' ? site.nameVi : site.name);
export function plainFaq(c, lang, cts) {
  const fillPlain = (str) => String(str ?? '').replace(/\{([a-z]+)(?::([a-z0-9-]+))?\}/g, (m, k, arg) => {
    switch (k) {
      case 'site': return siteNameOf(lang);
      case 'domain': return new URL(site.url).host;
      case 'hotline': case 'phone': return cts.hotline || '';
      case 'whatsapp': return 'WhatsApp';
      case 'zalo': return 'Zalo';
      case 'telegram': return 'Telegram';
      case 'url': return site.url + pageUrl(arg, lang);
      default: return m;
    }
  }).replace(/<[^>]+>/g, '');
  return (c.faq || []).map((f) => ({ q: fillPlain(f[0]), a: fillPlain(f[1]) }));
}

// Câu hỏi nhanh có số liệu (mất bao lâu, giá bao nhiêu) của một chiều theo ngày đang xem
export function quickOf(live, id, trips, date, lang) {
  const r = live.routes.get(id);
  if (!r) return [];
  return quickFaq({
    trips, route: { distanceKm: r.distance_km, durationMinutes: r.duration_minutes },
    fromName: cityName(r.from_city, r.from_name, lang), toName: cityName(r.to_city, r.to_name, lang), date, lang,
  });
}

/**
 * Phần số liệu của trang theo loại xe cho một ngày: chuyến đã lọc theo loại xe của từng chiều,
 * số liệu đầu trang, bảng nhà xe, điểm đón trả, câu hỏi nhanh. Dùng cho trang (rewrite) và /api/trips?kind=.
 */
export function vehicleParts(live, sched, kind, lang, date) {
  const V = vehicleText(lang);
  const ids = mainIds(live); // trang loại xe chỉ có tuyến Huế ⇄ Phong Nha
  const per = Object.fromEntries(ids.map((id) => {
    const s = sched?.get(id);
    return [id, s ? filterSched(s, kind) : { all: live.tripsOf(id, lang).filter((t) => isKind(t, kind)), upcoming: null }];
  }));
  const all = ids.flatMap((id) => per[id].all);
  const byTo = (to) => ids.filter((id) => live.routes.get(id).to_city === to).flatMap((id) => per[id].all);
  const hueR = ids.map((id) => live.routes.get(id)).find((r) => r.from_city === 'hue' || r.to_city === 'hue');
  const names = {
    hue: cityName('hue', hueR ? (hueR.from_city === 'hue' ? hueR.from_name : hueR.to_name) : 'Huế', lang),
    pn: cityName('phong-nha', hueR ? (hueR.from_city === 'hue' ? hueR.to_name : hueR.from_name) : 'Phong Nha', lang),
  };
  const quick = vehicleQuick(all, sched ? date : null, lang, V, kind, names);
  return {
    V, per, all, names, quick,
    facts: vehicleFacts(all, lang, ui(lang).contact),
    opsHtml: opsTableHtml(all, lang, V),
    stopsHtml: stopsHtml(byTo('phong-nha'), byTo('hue'), V, names),
    quickHtml: quickHtml(quick),
  };
}

export function langOfPath(pathname) {
  const info = parsePath(pathname);
  if (info) return info;
  const m = pathname.match(/^\/([a-z]{2})\//);
  return { lang: m && CODES.includes(m[1]) ? m[1] : 'en', key: null, routeId: '' };
}

export function rewrite(response, live, pathname, opts = {}) {
  const { lang, key, routeId: rid } = langOfPath(pathname);
  const c = CONTENT[lang] || CONTENT.vi;
  const routeId = key === 'route' && live.routes.has(rid) ? rid : null;
  // Chuyến theo ngày (worker/schedule.js): sched.get(id).all = mọi chuyến trong ngày, .upcoming = chuyến còn chạy
  const sched = opts.sched || null;
  const dayOf = (id) => sched?.get(id) || null;
  const allOf = (id) => dayOf(id)?.all || live.tripsOf(id, lang);
  const trips = routeId ? allOf(routeId) : [];
  const shown = routeId ? (dayOf(routeId)?.upcoming || trips) : [];
  const route = routeId ? live.routes.get(routeId) : null;
  const cts = live.contacts;

  const perRoute = (fn, perDay = false) => ({
    element(el) {
      const id = el.getAttribute('data-route');
      if (id && live.routes.has(id)) el.setInnerContent(fn(perDay && dayOf(id) ? dayListOf(dayOf(id)) : allOf(id)));
    },
  });
  const noticeKey = lang === 'vi' ? 'notice' : 'notice_en';

  let rw = new HTMLRewriter()
    .on('[data-live="notice"]', { element(el) { if (noticeKey in live.settings) el.setInnerContent(live.settings[noticeKey] || ''); } })
    .on('[data-live="min-price"]', perRoute((l) => priceOrContact(l, lang)))
    // Số liệu "mỗi ngày": hôm nay dùng danh sách cả ngày (xem dayList trong worker/schedule.js)
    .on('[data-live="trip-count"]', perRoute((l) => String(l.length), true))
    .on('[data-live="op-count"]', perRoute((l) => String(new Set(l.map((t) => t.operatorId)).size), true))
    .on('[data-live="first-dep"]', perRoute((l) => l[0]?.departure || '--:--', true))
    .on('[data-ch]', { element(el) { const k = el.getAttribute('data-ch'); if (cts[k]) el.setAttribute('href', contactHref(k, cts[k])); } })
    .on('[data-ct]', { element(el) { const k = el.getAttribute('data-ct'); el.setInnerContent(contactText(k, cts[k])); } })
    .on('[data-cs]', { element(el) { if (cts[el.getAttribute('data-cs')]) el.removeAttribute('hidden'); else el.setAttribute('hidden', ''); } });

  // Ô chọn ngày: ngày đang xem, từ hôm nay đến 180 ngày tới (giờ Việt Nam)
  if (sched && opts.date) {
    const anyEst = [...sched.values()].some((s) => s.estimated && (!routeId || s.routeId === routeId));
    rw = rw
      .on('input[data-live="date"]', { element(el) { el.setAttribute('value', opts.date); el.setAttribute('min', vnToday()); el.setAttribute('max', addDays(vnToday(), MAX_DAYS)); } })
      .on('[data-live="date-note"]', { element(el) { if (anyEst) { el.setInnerContent(ui(lang).estNote); el.removeAttribute('hidden'); } else el.setAttribute('hidden', ''); } });
    // Thẻ chiều xe dẫn tới đúng ngày đang xem
    if (opts.date !== vnToday()) rw = rw.on('a.dir-card[data-route]', { element(el) { const h = el.getAttribute('href') || ''; if (!h.includes('?')) el.setAttribute('href', `${h}?date=${opts.date}`); } });
  }

  if (key === 'home') {
    // Danh sách chuyến trên trang chủ (8 chuyến đầu của mỗi chiều)
    rw = rw.on('[data-live="home-trips"]', {
      element(el) {
        const id = el.getAttribute('data-route');
        const r = live.routes.get(id);
        if (!r) return;
        const side = hueSide(r.from_city, r.to_city);
        el.setInnerContent(dayOf(id) ? listHtml(dayOf(id), lang, side, 8) : tripList(live.tripsOf(id, lang).slice(0, 8), lang, side), { html: true });
      },
    });
    // Khách ở gần Phong Nha (đoán theo mạng): mở sẵn chiều Phong Nha → Huế
    const pn = opts.near === 'phong-nha' ? mainIds(live).find((id) => live.routes.get(id).to_city === 'hue') : null;
    if (pn) {
      rw = rw
        .on('#home-trips', { element(el) { el.setAttribute('data-default', pn); } })
        .on('.dir-tab', { element(el) { el.setAttribute('aria-selected', String(el.getAttribute('data-dir') === pn)); } })
        .on('.home-trip-panel', { element(el) { if (el.getAttribute('data-dir') === pn) el.removeAttribute('hidden'); else el.setAttribute('hidden', ''); } })
        .on('#hero-search option[data-dir]', { element(el) { if (el.getAttribute('data-dir') === pn) el.setAttribute('selected', ''); else el.removeAttribute('selected'); } });
    }
  }

  const faqs = live.faqs ? faqFor(live.faqs, lang) : null;
  if (faqs && faqs.length) {
    rw = rw.on('[data-live="faq"]', { element(el) { el.setInnerContent(faqHtml(faqs, key === 'home'), { html: true }); } });
  }

  // Câu hỏi nhanh có số liệu thật của ngày đang xem (trang chủ, Hỏi đáp: mọi chiều; trang chiều xe: chiều đó)
  const day = opts.date || null;
  const quickFor = (id) => quickOf(live, id, allOf(id), sched ? day : null, lang);
  // Trang chủ, Hỏi đáp: câu hỏi nhanh và dữ liệu có cấu trúc của tuyến chính Huế ⇄ Phong Nha
  const routeIds = mainIds(live);
  rw = rw.on('[data-live="quick-faq"]', {
    element(el) {
      const id = el.getAttribute('data-route');
      const items = id ? (live.routes.has(id) ? quickFor(id) : []) : routeIds.flatMap(quickFor);
      if (items.length) el.setInnerContent(quickFaqHtml(items), { html: true });
    },
  });
  if (key === 'home' || key === 'faq') {
    const items = [...routeIds.flatMap(quickFor), ...(faqs && faqs.length ? faqs : plainFaq(c, lang, cts))];
    let ld = faqJsonLd(items, lang);
    if (key === 'home') {
      const homeUrl = site.url + pageUrl('home', lang);
      const routesLd = routeIds.map((id) => {
        const r = live.routes.get(id);
        return { name: `${cityName(r.from_city, r.from_name, lang)} → ${cityName(r.to_city, r.to_name, lang)}`, url: site.url + pageUrl('route', lang, id),
          stats: routeStats(allOf(id), { distanceKm: r.distance_km, durationMinutes: r.duration_minutes }) };
      });
      const areas = [...new Set(routeIds.flatMap((id) => { const r = live.routes.get(id); return [cityName(r.from_city, r.from_name, lang), cityName(r.to_city, r.to_name, lang)]; }))];
      ld = [...siteJsonLd({ lang, name: siteNameOf(lang), homeUrl, contacts: cts, routes: routesLd, areas }), ld];
    }
    rw = rw.on('script#page-jsonld', { element(el) { el.setInnerContent(jsonForScript(ld), { html: true }); } });
  }

  // Trang theo loại xe (xe giường nằm, xe limousine): chuyến của ngày đang xem đã lọc theo loại xe, cả hai chiều
  if (key === 'vehicle' && VEHICLES[rid]) {
    const v = vehicleParts(live, sched, rid, lang, day);
    const page = site.url + pageUrl('vehicle', lang, rid);
    const sideOf = (id) => { const r = live.routes.get(id); return r ? hueSide(r.from_city, r.to_city) : 'hue'; };
    const tripLd = Object.entries(v.per).flatMap(([id, s]) => {
      const r = live.routes.get(id);
      return routeJsonLd({
        siteUrl: site.url, homeUrl: '', routesUrl: '', homeLabel: '', routesLabel: '', currency: site.currency,
        pageUrl: site.url + pageUrl('route', lang, id), routeLabel: '',
        fromName: cityName(r.from_city, r.from_name, lang), toName: cityName(r.to_city, r.to_name, lang),
        trips: (s.upcoming || s.all).slice(0, 10),
      }).slice(1);
    });
    const jsonLd = vehicleJsonLd({ siteUrl: site.url, homeUrl: pageUrl('home', lang), homeLabel: c.nav.home, pageUrl: page,
      label: v.V.items[rid].crumb, faq: [...v.quick, ...staticFaq(v.V, rid)], lang, tripLd });
    const text = (k) => ({ element(el) { el.setInnerContent(v.facts[k]); } });
    rw = rw
      .on('[data-live="v-list"]', {
        element(el) {
          const id = el.getAttribute('data-route');
          const s = v.per[id];
          if (!s) return;
          el.setInnerContent(s.upcoming ? listHtml(s, lang, sideOf(id)) : tripList(s.all, lang, sideOf(id), v.V.ui.noTrips), { html: true });
        },
      })
      .on('[data-live="v-price"]', text('price'))
      .on('[data-live="v-trips"]', text('trips'))
      .on('[data-live="v-ops"]', text('ops'))
      .on('[data-live="v-dur"]', text('dur'))
      .on('[data-live="v-ops-table"]', { element(el) { el.setInnerContent(v.opsHtml, { html: true }); } })
      .on('[data-live="v-stops"]', { element(el) { el.setInnerContent(v.stopsHtml, { html: true }); } })
      .on('[data-live="v-quick"]', { element(el) { el.setInnerContent(v.quickHtml, { html: true }); } })
      .on('script#page-jsonld', { element(el) { el.setInnerContent(jsonForScript(jsonLd), { html: true }); } });
  }

  if (route) {
    const from = cityName(route.from_city, route.from_name, lang), to = cityName(route.to_city, route.to_name, lang);
    const page = site.url + pageUrl('route', lang, routeId);
    const side = hueSide(route.from_city, route.to_city);
    const description = routeDescription({ fromName: from, toName: to, trips, distanceKm: route.distance_km, durationMinutes: route.duration_minutes, lang, side });
    const label = c.route.crumb.replace('{from}', from).replace('{to}', to);
    const jsonLd = [...routeJsonLd({
      siteUrl: site.url, homeUrl: pageUrl('home', lang), routesUrl: pageUrl('routes', lang), homeLabel: c.nav.home, routesLabel: c.nav.routes,
      currency: site.currency, pageUrl: page, routeLabel: label, fromName: from, toName: to, trips: shown,
    })];
    const quick = quickFor(routeId);
    if (quick.length) jsonLd.push(faqJsonLd(quick, lang));
    rw = rw
      .on('[data-live="trips"]', { element(el) { el.setInnerContent(dayOf(routeId) ? listHtml(dayOf(routeId), lang, side) : tripList(trips, lang, side), { html: true }); } })
      .on('[data-live="op-options"]', { element(el) { el.setInnerContent(filterOptions(shown, 'operatorId', 'operatorName', lang), { html: true }); } })
      .on('[data-live="type-options"]', { element(el) { el.setInnerContent(filterOptions(shown, 'busType', 'busTypeName', lang), { html: true }); } })
      .on('script#page-jsonld', { element(el) { el.setInnerContent(jsonForScript(jsonLd), { html: true }); } })
      .on('meta[name="description"], meta[property="og:description"]', { element(el) { el.setAttribute('content', description); } });
  }
  return rw.transform(response);
}
