// Hàm dựng HTML dùng chung cho 2 nơi:
// - Astro, lúc build trang tĩnh (dữ liệu từ src/data/*.json, dùng làm bản dự phòng)
// - Worker, lúc khách mở trang (dữ liệu thật từ D1)
// Sửa giao diện thẻ chuyến xe ở đây là đủ cho cả hai.

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const formatPrice = (n) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';

export const formatDuration = (m) => {
  if (!m && m !== 0) return '';
  const h = Math.floor(m / 60), mm = m % 60;
  return mm ? `${h} giờ ${mm} phút` : `${h} giờ`;
};

// trip: { id, operatorId, operatorName, rating, busType, busTypeName, departure, arrival,
//         arrivesNextDay, durationMinutes, price, pickup, dropoff }
export function tripCard(t) {
  const rating = t.rating ? ` <span class="rating">★ ${esc(t.rating)}</span>` : '';
  return `<article class="trip" data-type="${esc(t.busType)}" data-op="${esc(t.operatorId)}" data-price="${esc(t.price)}" data-dep="${esc(t.departure)}">
  <div class="trip-time">
    <div><strong class="big">${esc(t.departure)}</strong><div class="muted small">${esc(t.pickup)}</div></div>
    <div class="trip-dur muted small">${esc(formatDuration(t.durationMinutes))}</div>
    <div><strong class="big">${esc(t.arrival)}</strong>${t.arrivesNextDay ? '<sup class="next-day"> +1 ngày</sup>' : ''}<div class="muted small">${esc(t.dropoff)}</div></div>
  </div>
  <div class="trip-info">
    <div class="op">${esc(t.operatorName)}${rating}</div>
    <div class="muted small">${esc(t.busTypeName)}</div>
  </div>
  <div class="trip-buy">
    <div class="price">${esc(formatPrice(t.price))}</div>
    <button type="button" class="btn btn-primary book" data-trip="${esc(t.id)}">Đặt chỗ</button>
  </div>
</article>`;
}

export const tripList = (trips) =>
  trips.map(tripCard).join('\n') + '\n<p class="empty muted"' + (trips.length ? ' hidden' : '') + '>' +
  (trips.length ? 'Không có chuyến khớp bộ lọc.' : 'Tuyến này đang cập nhật lịch chạy. Bạn gọi hotline để được tư vấn.') + '</p>';

// Các ô chọn trong bộ lọc
export function filterOptions(trips, idKey, nameKey) {
  const seen = new Map();
  for (const t of trips) if (!seen.has(t[idKey])) seen.set(t[idKey], t[nameKey]);
  return '<option value="">Tất cả</option>' + [...seen].map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('');
}

export const minPrice = (trips) => (trips.length ? Math.min(...trips.map((t) => t.price)) : null);

export function routeJsonLd({ siteUrl, currency, pageUrl, routeLabel, fromName, toName, trips }) {
  return [
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: siteUrl + '/' },
        { '@type': 'ListItem', position: 2, name: 'Các tuyến', item: siteUrl + '/tuyen/' },
        { '@type': 'ListItem', position: 3, name: routeLabel, item: pageUrl },
      ],
    },
    ...trips.map((t) => ({
      '@context': 'https://schema.org', '@type': 'BusTrip',
      name: `${fromName} - ${toName} ${t.departure}`,
      departureBusStop: { '@type': 'BusStop', name: t.pickup },
      arrivalBusStop: { '@type': 'BusStop', name: t.dropoff },
      provider: { '@type': 'Organization', name: t.operatorName },
      offers: { '@type': 'Offer', price: t.price, priceCurrency: currency, url: pageUrl },
    })),
  ];
}

// JSON an toàn để nhét vào <script>
export const jsonForScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

export function routeDescription({ fromName, toName, trips, distanceKm, durationMinutes }) {
  const min = minPrice(trips);
  const ops = new Set(trips.map((t) => t.operatorId)).size;
  const head = min ? `Vé xe ${fromName} đi ${toName} từ ${formatPrice(min)}. ` : `Vé xe ${fromName} đi ${toName}. `;
  return head + `${trips.length} chuyến mỗi ngày của ${ops} nhà xe, quãng đường ${distanceKm} km, đi khoảng ${formatDuration(durationMinutes)}.`;
}
