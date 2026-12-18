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
