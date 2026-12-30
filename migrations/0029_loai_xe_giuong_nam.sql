-- Loại xe "Limousine giường nằm": xe giường nằm Vexere ghi tên kiểu "Limousine giường 24 chỗ" (không có chữ phòng/cabin).
-- Trước đây tên này hiện nguyên tiếng Việt ở mọi ngôn ngữ; worker/schedule.js (busTypeOf) nay đổi sang loại xe này để có tên dịch sẵn.
INSERT INTO bus_types (id, name, names) VALUES
  ('limo-giuong', 'Limousine giường nằm', '{"en": "Limousine, sleeper berths", "fr": "Limousine à couchettes", "de": "Limousine mit Schlafplätzen", "es": "Limusina con literas", "pt": "Limusine com leitos", "zh": "豪华卧铺车", "ja": "リムジン（寝台）", "ko": "리무진 (침대)", "th": "ลีมูซีน (เตียงนอน)", "ru": "Лимузин, спальные места"}')
ON CONFLICT(id) DO UPDATE SET name = excluded.name, names = excluded.names;
