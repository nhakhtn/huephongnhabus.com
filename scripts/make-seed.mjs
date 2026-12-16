// Sinh file migration dữ liệu mẫu từ các file JSON trong src/data.
// Chạy: node scripts/make-seed.mjs  (ghi đè migrations/0002_du_lieu_mau.sql)
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(`src/data/${f}`, root), 'utf8'));
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? '1' : '0') : `'${String(v).replace(/'/g, "''")}'`);
const insert = (table, cols, rows) =>
  rows.length ? `INSERT INTO ${table} (${cols.join(', ')}) VALUES\n${rows.map((r) => `  (${r.map(q).join(', ')})`).join(',\n')};\n` : '';

const sql = [
  '-- Dữ liệu mẫu, sinh tự động từ src/data/*.json bằng scripts/make-seed.mjs. Không phải dữ liệu thật.\n',
  insert('cities', ['id', 'name', 'region'], read('cities.json').map((c) => [c.id, c.name, c.region])),
  insert('operators', ['id', 'name', 'rating', 'phone', 'description'], read('operators.json').map((o) => [o.id, o.name, o.rating, o.phone, o.description])),
  insert('bus_types', ['id', 'name'], read('bus-types.json').map((b) => [b.id, b.name])),
  insert('routes', ['id', 'from_city', 'to_city', 'distance_km', 'duration_minutes', 'description'],
    read('routes.json').map((r) => [r.id, r.from, r.to, r.distanceKm, r.durationMinutes, r.description])),
  insert('trips', ['id', 'route_id', 'operator_id', 'bus_type', 'departure', 'arrival', 'arrives_next_day', 'duration_minutes', 'price', 'pickup', 'dropoff'],
    read('trips.json').map((t) => [t.id, t.routeId, t.operatorId, t.busType, t.departure, t.arrival, t.arrivesNextDay, t.durationMinutes, t.price, t.pickup, t.dropoff])),
].join('\n');
writeFileSync(new URL('migrations/0002_du_lieu_mau.sql', root), sql);
console.log('Đã ghi migrations/0002_du_lieu_mau.sql');
