// Chuyến còn đặt online được không (trang, /api/trips, /api/v1, máy chủ nhận đơn cùng dùng).
// Văn phòng làm 6:00-22:00 giờ Việt Nam: cần ít nhất OFFICE_LEAD phút giờ làm việc giữa lúc đặt và giờ xe chạy
// để kịp hỏi chỗ nhà xe và báo khách. Ví dụ: xe 00:30 phải đặt trước 20:00 hôm trước; xe 06:00 trước 20:00 hôm trước;
// xe 14:00 trước 12:00 cùng ngày. Chuyến không kịp: thẻ chuyến mời nhắn WhatsApp/Zalo/gọi thay cho nút Đặt chỗ.
export const OFFICE_OPEN = 6 * 60;
export const OFFICE_CLOSE = 22 * 60;
export const OFFICE_LEAD = 120;

const VN = 7 * 3600 * 1000;
const DAY = 864e5;

/** Mốc thời gian (ms) của giờ xe chạy: date 'YYYY-MM-DD', dep 'HH:MM', giờ Việt Nam. */
export function departAt(date, dep) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || !/^\d{2}:\d{2}$/.test(String(dep || ''))) return NaN;
  return Date.parse(`${date}T${dep}:00+07:00`);
}

/** Số phút giờ làm việc của văn phòng từ lúc now (ms) tới lúc xe chạy (ms). */
export function officeMinutes(now, depart) {
  if (!(depart > now)) return 0;
  let total = 0;
  // Nửa đêm giờ Việt Nam của ngày now
  let day = Math.floor((now + VN) / DAY) * DAY - VN;
  for (; day < depart; day += DAY) {
    const open = Math.max(now, day + OFFICE_OPEN * 60000);
    const close = Math.min(depart, day + OFFICE_CLOSE * 60000);
    if (close > open) total += (close - open) / 60000;
    if (total >= OFFICE_LEAD) break;
  }
  return total;
}

/** true nếu khách còn đặt online chuyến này; không có ngày hoặc giờ thì coi như đặt được. */
export function bookableOnline(date, dep, now = Date.now()) {
  const at = departAt(date, dep);
  if (Number.isNaN(at)) return true;
  return officeMinutes(now, at) >= OFFICE_LEAD;
}
