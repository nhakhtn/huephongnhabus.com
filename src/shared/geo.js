// Đoán chiều xe theo nơi khách đang ở, không hỏi khách.
// Gần Phong Nha (trong 50 km, gồm cả Đồng Hới) thì gợi ý chiều Phong Nha → Huế; còn lại mặc định Huế → Phong Nha.
export const PHONG_NHA = [17.61, 106.31];
export const HUE = [16.4637, 107.5909];
export const NEAR_KM = 50;

export function km(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b[0] - a[0]), dLon = r(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// 'phong-nha' khi gần Phong Nha, 'hue' khi gần Huế, null khi không rõ
export function nearSide(lat, lon) {
  const p = [Number(lat), Number(lon)];
  if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || (p[0] === 0 && p[1] === 0)) return null;
  if (km(p, PHONG_NHA) <= NEAR_KM) return 'phong-nha';
  if (km(p, HUE) <= NEAR_KM) return 'hue';
  return null;
}
