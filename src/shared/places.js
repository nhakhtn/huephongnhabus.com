// Tên điểm đón, trả hiển thị cho khách. Nhà xe ghi tắt như "Văn phòng Huế" thì thêm địa chỉ cho rõ,
// chỉ với đúng nhà xe đó (nhà xe khác cũng có "Văn phòng Huế" ở chỗ khác).
// Thêm văn phòng mới: thêm một dòng vào OFFICES (op: tên nhà xe hoặc mã, name: tên điểm, đã bỏ dấu, viết thường).
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

const OFFICES = [
  { op: /hk[ -]?buslines/, name: /^(van phong|vp) hue$/, label: 'Văn phòng Huế - 23 Đồng Khởi' }, // Minh Trí, 18/12/2026
  { op: /tan[ -]?quang[ -]?dung/, name: /^(van phong|vp) hue$/, label: 'Văn phòng Huế - Bến xe phía Nam Huế' }, // Minh Trí, 18/12/2026
];

/** name: tên điểm (có thể nhiều điểm nối bằng " / "); op: mã và tên nhà xe */
export function placeLabel(name, ...op) {
  if (!name) return name;
  const who = plain(op.filter(Boolean).join(' '));
  const offices = OFFICES.filter((o) => o.op.test(who));
  if (!offices.length) return name;
  return String(name).split(' / ').map((n) => offices.find((o) => o.name.test(plain(n)))?.label || n).join(' / ');
}

// Trang tiếng nước ngoài: tên điểm đón, trả không dấu, chữ chung (văn phòng, bến xe, khách sạn...) ghi tiếng Anh.
// Ví dụ "Văn phòng Huế - 23 Đồng Khởi" -> "Hue office - 23 Dong Khoi", "38 Trần Cao Văn" -> "38 Tran Cao Van".
const unaccent = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFC');
const SIDE = { nam: 'South', bac: 'North', dong: 'East', tay: 'West' };
const EN_PARTS = [
  [/^(?:van phong|vp)\s+(.+)$/i, (m) => `${m[1]} office`],
  [/^ben xe phia (nam|bac|dong|tay)\s+(.+)$/i, (m) => `${m[2]} ${SIDE[m[1].toLowerCase()]} Bus Station`],
  [/^ben xe\s+(.+)$/i, (m) => `${m[1]} Bus Station`],
  [/^khach san\s+(.+)$/i, (m) => `${m[1]} Hotel`],
  [/^ga\s+(.+)$/i, (m) => `${m[1]} Railway Station`],
  [/^san bay\s+(.+)$/i, (m) => `${m[1]} Airport`],
  [/^cho\s+(.+)$/i, (m) => `${m[1]} Market`],
  [/^duong\s+(.+)$/i, (m) => `${m[1]} Street`],
];
const enPart = (part) => {
  const p = unaccent(part).replace(/\s+/g, ' ').trim();
  for (const [re, f] of EN_PARTS) { const m = p.match(re); if (m) return f(m); }
  return p;
};

/** Tên điểm hiển thị theo ngôn ngữ trang: tiếng Việt giữ nguyên (có nhãn văn phòng), tiếng khác không dấu, chữ chung tiếng Anh. */
export function placeName(name, lang, ...op) {
  const label = placeLabel(name, ...op);
  if (!label || lang === 'vi') return label;
  return String(label).split(' / ').map((one) => one
    .replace(/,?\s*(đón|trả)\s+tận\s+nơi\s*$/i, '') // trang đã có dòng "đón, trả tận nơi trong TP Huế" riêng
    .split(/\s+-\s+/).map((seg) => seg.split(/\s+hoặc\s+/i).map(enPart).join(' or ')).join(' - ')).join(' / ');
}
