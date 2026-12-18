// Hàm dựng HTML dùng chung cho 2 nơi:
// - Astro, lúc build trang tĩnh (dữ liệu từ src/data/*.json, dùng làm bản dự phòng)
// - Worker, lúc khách mở trang (dữ liệu thật từ D1)
// Sửa giao diện thẻ chuyến xe ở đây là đủ cho cả hai. Chữ theo ngôn ngữ nằm trong src/i18n/ui.js.
import { ui, formatPrice, formatDuration } from '../i18n/ui.js';
export { formatPrice, formatDuration };

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// trip: { id, operatorId, operatorName, rating, busType, busTypeName, departure, arrival,
//         arrivesNextDay, durationMinutes, price, pickup, dropoff }
export function tripCard(t, lang = 'vi', side = null) {
  const u = ui(lang);
  const door = (s) => (side === s ? `<div class="hue-door small">${esc(s === 'pick' ? u.hotelPick : u.hotelDrop)}</div>` : '');
  const rating = t.rating ? ` <span class="rating">★ ${esc(t.rating)}</span>` : '';
  return `<article class="trip" data-type="${esc(t.busType)}" data-op="${esc(t.operatorId)}" data-price="${esc(t.price || 0)}" data-dep="${esc(t.departure)}"${t.date ? ` data-date="${esc(t.date)}"` : ''}>
  <div class="trip-time">
    <div><strong class="big">${esc(t.departure)}</strong><div class="muted small">${esc(t.pickup)}</div>${door('pick')}</div>
    <div class="trip-dur muted small">${esc(formatDuration(t.durationMinutes, lang))}</div>
    <div><strong class="big">${t.arrival ? `${t.arrivalApprox ? '≈' : ''}${esc(t.arrival)}` : '--:--'}</strong>${t.arrivesNextDay ? `<sup class="next-day"> ${esc(u.nextDay)}</sup>` : ''}<div class="muted small">${esc(t.dropoff)}</div>${door('drop')}</div>
  </div>
  <div class="trip-info">
    ${t.photo ? `<a class="trip-photo" href="${esc(t.photo)}" target="_blank" rel="noopener"><img src="${esc(t.photo)}" alt="${esc(t.operatorName)}" loading="lazy" width="96" height="64"></a>` : ''}
    <div><div class="op">${esc(t.operatorName)}${rating}</div>
    <div class="muted small">${esc(t.busTypeName)}</div></div>
  </div>
  <div class="trip-buy">
    <div class="price">${esc(t.price ? formatPrice(t.price, lang) : u.contact)}</div>
    ${t.seatsLeft != null && t.seatsLeft > 0 ? `<div class="seats-left small${t.seatsLeft <= 5 ? ' few' : ''}">${esc(u.seatsLeft(t.seatsLeft))}</div>` : ''}
    <div class="no-fee small">${esc(u.noFee)}</div>
    <button type="button" class="btn btn-primary book" data-trip="${esc(t.id)}">${esc(u.book)}</button>
  </div>
</article>`;
}

// emptyText: chữ khi không có chuyến (mặc định: tuyến đang cập nhật lịch chạy)
export function tripList(trips, lang = 'vi', side = null, emptyText = null) {
  const u = ui(lang);
  return trips.map((t) => tripCard(t, lang, side)).join('\n') + '\n<p class="empty muted"' + (trips.length ? ' hidden' : '') + ` data-nomatch="${esc(u.noMatch)}">` +
    esc(trips.length ? u.noMatch : emptyText || u.noTrips) + '</p>';
}

// Các ô chọn trong bộ lọc
export function filterOptions(trips, idKey, nameKey, lang = 'vi') {
  const seen = new Map();
  for (const t of trips) if (!seen.has(t[idKey])) seen.set(t[idKey], t[nameKey]);
  return `<option value="">${esc(ui(lang).all)}</option>` + [...seen].map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('');
}

export const minPrice = (trips) => { const p = trips.map((t) => t.price).filter((x) => x > 0); return p.length ? Math.min(...p) : null; };
export const priceOrContact = (trips, lang) => { const p = minPrice(trips); return p ? formatPrice(p, lang) : ui(lang).contact; };

export function routeJsonLd({ siteUrl, homeUrl, routesUrl, homeLabel, routesLabel, currency, pageUrl, routeLabel, fromName, toName, trips }) {
  return [
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: homeLabel, item: siteUrl + homeUrl },
        { '@type': 'ListItem', position: 2, name: routesLabel, item: siteUrl + routesUrl },
        { '@type': 'ListItem', position: 3, name: routeLabel, item: pageUrl },
      ],
    },
    ...trips.map((t) => ({
      '@context': 'https://schema.org', '@type': 'BusTrip',
      name: `${fromName} - ${toName} ${t.departure}`,
      departureBusStop: { '@type': 'BusStop', name: t.pickup },
      arrivalBusStop: { '@type': 'BusStop', name: t.dropoff },
      provider: { '@type': 'Organization', name: t.operatorName },
      ...(t.price ? { offers: { '@type': 'Offer', price: t.price, priceCurrency: currency, url: pageUrl } } : {}),
    })),
  ];
}

export function routeDescription({ fromName, toName, trips, distanceKm, durationMinutes, lang = 'vi', side = null }) {
  const min = minPrice(trips);
  const ops = new Set(trips.map((t) => t.operatorId)).size;
  const base = ui(lang).desc(fromName, toName, min ? formatPrice(min, lang) : '', trips.length, ops, distanceKm, formatDuration(durationMinutes, lang));
  if (!side) return base;
  const extra = side === 'pick' ? ui(lang).hotelPick : ui(lang).hotelDrop;
  return ['zh', 'ja'].includes(lang) ? `${base}${extra}。` : lang === 'th' ? `${base} ${extra}` : `${base} ${extra}.`;
}

// JSON an toàn để nhét vào <script>
export const jsonForScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
