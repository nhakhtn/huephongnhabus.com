// Điểm đón, trả trên bản đồ (trang /map/, quản trị /admin/diem-don/).
// Tên điểm từ Vexere là chữ tự do, không có toạ độ: quản trị đặt ghim cho từng điểm (bảng stop_points, migration 0031).
// Điểm chưa có ghim thì gom vào ghim trung tâm thành phố.

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** Khoá một điểm: mã thành phố + tên điểm đã bỏ dấu, viết thường (vd "hue|van phong hue 23 dong khoi"). */
export const stopKey = (city, name) => `${city}|${plain(name).slice(0, 150)}`;

/** Tách tên ghép "A / B" (Vexere gộp nhiều điểm đón của một chuyến) thành từng điểm. */
export const splitStops = (name) => String(name || '').split(' / ').map((s) => s.trim()).filter(Boolean);

// Trung tâm thành phố (gần đúng), dùng cho ghim gom các điểm chưa có vị trí và khung bản đồ ban đầu
export const CITY_CENTER = {
  'ninh-binh': [20.2506, 105.9745],
  'phong-nha': [17.6098, 106.3093],
  hue: [16.4637, 107.5909],
  'da-nang': [16.0544, 108.2022],
  'hoi-an': [15.8801, 108.338],
};

// Khung bao quanh vùng có xe (Ninh Bình tới Hội An), để kiểm toạ độ nhập trong quản trị
export const AREA = { minLat: 14.5, maxLat: 21.5, minLon: 104.5, maxLon: 109.5 };
export const inArea = (lat, lon) => lat >= AREA.minLat && lat <= AREA.maxLat && lon >= AREA.minLon && lon <= AREA.maxLon;

/** Đọc toạ độ từ link Google Maps đầy đủ hoặc chữ "lat, lon". Trả [lat, lon] hoặc null. Link rút gọn (maps.app.goo.gl) cần mở ra trước. */
export function coordsFrom(text) {
  const s = decodeURIComponent(String(text || '')).trim();
  const tries = [
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, // địa điểm đã ghim
    /@(-?\d+\.\d+),(-?\d+\.\d+)/, // tâm bản đồ
    /[?&](?:q|query|ll|destination|center)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/,
  ];
  for (const re of tries) {
    const m = s.match(re);
    if (m) {
      const lat = Number(m[1]), lon = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return [lat, lon];
    }
  }
  return null;
}
