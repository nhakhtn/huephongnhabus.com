// Sinh file migration dữ liệu mẫu từ các file JSON trong src/data.
// Chạy: node scripts/make-seed.mjs migrations/<tên file>.sql
// File sinh ra xóa sạch dữ liệu tuyến/chuyến cũ rồi nạp lại từ JSON (bảng bookings giữ nguyên).
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const out = process.argv[2];
if (!out) { console.error('Cần tên file, ví dụ: node scripts/make-seed.mjs migrations/0004_du_lieu.sql'); process.exit(1); }
const read = (f) => JSON.parse(readFileSync(new URL(`src/data/${f}`, root), 'utf8'));
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? '1' : '0') : `'${String(v).replace(/'/g, "''")}'`);
// Thêm mới hoặc cập nhật theo id
const insert = (table, cols, rows) =>
  rows.length
    ? `INSERT INTO ${table} (${cols.join(', ')}) VALUES\n${rows.map((r) => `  (${r.map(q).join(', ')})`).join(',\n')}\n` +
      `ON CONFLICT(id) DO UPDATE SET ${cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')};\n`
    : '';

const sql = [
  '-- Dữ liệu mẫu, sinh tự động từ src/data/*.json bằng scripts/make-seed.mjs. Không phải dữ liệu thật.\n',
  'DELETE FROM trips WHERE id NOT IN (SELECT trip_id FROM bookings);',
  'DELETE FROM routes WHERE id NOT IN (SELECT route_id FROM trips);',
  'DELETE FROM operators WHERE id NOT IN (SELECT operator_id FROM trips);',
  'DELETE FROM bus_types WHERE id NOT IN (SELECT bus_type FROM trips);',
  'DELETE FROM cities WHERE id NOT IN (SELECT from_city FROM routes UNION SELECT to_city FROM routes);\n',
  insert('cities', ['id', 'name', 'region'], read('cities.json').map((c) => [c.id, c.name, c.region])),
  insert('operators', ['id', 'name', 'rating', 'phone', 'description'], read('operators.json').map((o) => [o.id, o.name, o.rating, o.phone, o.description])),
  insert('bus_types', ['id', 'name', 'names'], read('bus-types.json').map((b) => [b.id, b.name, b.names ? JSON.stringify(b.names) : null])),
  insert('routes', ['id', 'from_city', 'to_city', 'distance_km', 'duration_minutes', 'description'],
    read('routes.json').map((r) => [r.id, r.from, r.to, r.distanceKm, r.durationMinutes, r.description])),
  insert('trips', ['id', 'route_id', 'operator_id', 'bus_type', 'departure', 'arrival', 'arrives_next_day', 'duration_minutes', 'price', 'pickup', 'dropoff'],
    read('trips.json').map((t) => [t.id, t.routeId, t.operatorId, t.busType, t.departure, t.arrival, t.arrivesNextDay, t.durationMinutes, t.price, t.pickup, t.dropoff])),
].join('\n');
writeFileSync(new URL(out, root), sql);
console.log(`Đã ghi ${out}`);
