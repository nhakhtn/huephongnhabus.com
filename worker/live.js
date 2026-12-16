// Điền số liệu thật từ D1 vào trang tĩnh ngay lúc khách mở trang (dùng HTMLRewriter của Cloudflare).
// Trang tĩnh đánh dấu các chỗ cần điền bằng data-live="...". Nếu D1 lỗi, khách vẫn thấy bản tĩnh.
import site from '../src/data/site.json';
import { tripList, filterOptions, minPrice, formatPrice, routeJsonLd, routeDescription, jsonForScript } from '../src/shared/render.js';

export async function loadLive(db) {
  const [settings, trips, routes] = await db.batch([
    db.prepare('SELECT key, value FROM settings'),
    db.prepare(`SELECT t.id, t.route_id, t.operator_id, o.name AS op_name, o.rating, t.bus_type, b.name AS bt_name,
                       t.departure, t.arrival, t.arrives_next_day, t.duration_minutes, t.price, t.pickup, t.dropoff
                FROM trips t JOIN operators o ON o.id = t.operator_id JOIN bus_types b ON b.id = t.bus_type
                WHERE t.active = 1 AND o.active = 1 ORDER BY t.departure`),
    db.prepare(`SELECT r.id, r.distance_km, r.duration_minutes, f.name AS from_name, d.name AS to_name
                FROM routes r JOIN cities f ON f.id = r.from_city JOIN cities d ON d.id = r.to_city`),
  ]);
  const byRoute = new Map();
  for (const r of trips.results) {
    const t = {
      id: r.id, operatorId: r.operator_id, operatorName: r.op_name, rating: r.rating, busType: r.bus_type, busTypeName: r.bt_name,
      departure: r.departure, arrival: r.arrival, arrivesNextDay: !!r.arrives_next_day, durationMinutes: r.duration_minutes,
      price: r.price, pickup: r.pickup, dropoff: r.dropoff,
    };
    if (!byRoute.has(r.route_id)) byRoute.set(r.route_id, []);
    byRoute.get(r.route_id).push(t);
  }
  return {
    settings: Object.fromEntries(settings.results.map((s) => [s.key, s.value])),
    routes: new Map(routes.results.map((r) => [r.id, r])),
    tripsOf: (id) => byRoute.get(id) || [],
  };
}

export function rewrite(response, live, pathname) {
  const m = pathname.match(/^\/tuyen\/([a-z0-9-]+)\/$/);
  const routeId = m && live.routes.has(m[1]) ? m[1] : null;
  const trips = routeId ? live.tripsOf(routeId) : [];
  const route = routeId ? live.routes.get(routeId) : null;

  const perRoute = (fn) => ({
    element(el) {
      const id = el.getAttribute('data-route');
      if (id && live.routes.has(id)) el.setInnerContent(fn(live.tripsOf(id)));
    },
  });

  let rw = new HTMLRewriter()
    .on('[data-live="notice"]', { element(el) { if ('notice' in live.settings) el.setInnerContent(live.settings.notice || ''); } })
    .on('[data-live="min-price"]', perRoute((l) => { const p = minPrice(l); return p ? formatPrice(p) : 'liên hệ'; }))
    .on('[data-live="trip-count"]', perRoute((l) => String(l.length)))
    .on('[data-live="op-count"]', perRoute((l) => String(new Set(l.map((t) => t.operatorId)).size)))
    .on('[data-live="first-dep"]', perRoute((l) => l[0]?.departure || '--:--'));

  if (route) {
    const pageUrl = `${site.url}/tuyen/${routeId}/`;
    const description = routeDescription({ fromName: route.from_name, toName: route.to_name, trips, distanceKm: route.distance_km, durationMinutes: route.duration_minutes });
    const jsonLd = routeJsonLd({ siteUrl: site.url, currency: site.currency, pageUrl, routeLabel: `${route.from_name} đi ${route.to_name}`, fromName: route.from_name, toName: route.to_name, trips });
    rw = rw
      .on('[data-live="trips"]', { element(el) { el.setInnerContent(tripList(trips), { html: true }); } })
      .on('[data-live="op-options"]', { element(el) { el.setInnerContent(filterOptions(trips, 'operatorId', 'operatorName'), { html: true }); } })
      .on('[data-live="type-options"]', { element(el) { el.setInnerContent(filterOptions(trips, 'busType', 'busTypeName'), { html: true }); } })
      .on('script#page-jsonld', { element(el) { el.setInnerContent(jsonForScript(jsonLd), { html: true }); } })
      .on('meta[name="description"], meta[property="og:description"]', { element(el) { el.setAttribute('content', description); } });
  }
  return rw.transform(response);
}
