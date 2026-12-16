-- Đổi sang 7 nhà xe thật trên tuyến Huế ⇄ Phong Nha (theo yêu cầu của Minh, 16/12/2026).
-- Chuyến mẫu đang gắn nhà xe mẫu được chia đều cho 7 nhà xe; giờ chạy và giá vẫn là số mẫu, sửa trong trang quản trị.
INSERT INTO operators (id, name, rating, phone, description) VALUES
  ('viet-lao', 'Việt Lào', NULL, NULL, NULL),
  ('hm-happycar', 'HM Happycar', NULL, NULL, NULL),
  ('thanh-thuy', 'Thành Thủy', NULL, NULL, NULL),
  ('tan-quang-dung', 'Tân Quang Dũng', NULL, NULL, NULL),
  ('hk-buslines', 'HK Buslines', NULL, NULL, NULL),
  ('tnt-travel-bus', 'TNT Travel Bus', NULL, NULL, NULL),
  ('g8-sapa-open-tour', 'G8 Sapa Open Tour', NULL, NULL, NULL)
ON CONFLICT(id) DO NOTHING;

UPDATE trips SET operator_id = 'viet-lao' WHERE id = 'hue-phong-nha-1' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'hm-happycar' WHERE id = 'hue-phong-nha-2' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'thanh-thuy' WHERE id = 'hue-phong-nha-3' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'tan-quang-dung' WHERE id = 'hue-phong-nha-4' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'hk-buslines' WHERE id = 'hue-phong-nha-5' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'tnt-travel-bus' WHERE id = 'hue-phong-nha-6' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'g8-sapa-open-tour' WHERE id = 'hue-phong-nha-7' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'viet-lao' WHERE id = 'hue-phong-nha-8' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'hm-happycar' WHERE id = 'phong-nha-hue-1' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'thanh-thuy' WHERE id = 'phong-nha-hue-2' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'tan-quang-dung' WHERE id = 'phong-nha-hue-3' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'hk-buslines' WHERE id = 'phong-nha-hue-4' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'tnt-travel-bus' WHERE id = 'phong-nha-hue-5' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'g8-sapa-open-tour' WHERE id = 'phong-nha-hue-6' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'viet-lao' WHERE id = 'phong-nha-hue-7' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
UPDATE trips SET operator_id = 'hm-happycar' WHERE id = 'phong-nha-hue-8' AND operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');

-- Chuyến bạn tự thêm còn gắn nhà xe mẫu cũng được chia đều.
UPDATE trips SET operator_id = CASE (rowid % 7) WHEN 0 THEN 'viet-lao' WHEN 1 THEN 'hm-happycar' WHEN 2 THEN 'thanh-thuy' WHEN 3 THEN 'tan-quang-dung' WHEN 4 THEN 'hk-buslines' WHEN 5 THEN 'tnt-travel-bus' WHEN 6 THEN 'g8-sapa-open-tour' END WHERE operator_id IN ('an-phu','cat-tuong','dong-xanh','gio-lao');
DELETE FROM operators WHERE id IN ('an-phu','cat-tuong','dong-xanh','gio-lao') AND id NOT IN (SELECT operator_id FROM trips);

-- 3 loại xe trên tuyến: Limousine ghế ngồi, giường phòng, giường phòng có WC.
INSERT INTO bus_types (id, name, names) VALUES
  ('limo-ghe-ngoi', 'Limousine ghế ngồi', '{"en": "Limousine, seats", "fr": "Limousine à sièges", "de": "Limousine mit Sitzplätzen", "es": "Limusina con asientos", "pt": "Limusine com assentos", "zh": "豪华座椅车", "ja": "リムジン（座席）", "ko": "리무진 (좌석)", "th": "ลีมูซีน (ที่นั่ง)", "ru": "Лимузин, сидячие места"}'),
  ('limo-giuong-phong', 'Limousine giường phòng', '{"en": "Limousine, sleeper cabins", "fr": "Limousine à cabines-couchettes", "de": "Limousine mit Schlafkabinen", "es": "Limusina con cabinas cama", "pt": "Limusine com cabines-leito", "zh": "豪华卧铺包厢车", "ja": "リムジン（個室寝台）", "ko": "리무진 (침대 캐빈)", "th": "ลีมูซีน (ห้องนอนส่วนตัว)", "ru": "Лимузин, спальные кабины"}'),
  ('limo-giuong-phong-wc', 'Limousine giường phòng có WC', '{"en": "Limousine, sleeper cabins with toilet", "fr": "Limousine à cabines-couchettes avec toilettes", "de": "Limousine mit Schlafkabinen und WC", "es": "Limusina con cabinas cama y baño", "pt": "Limusine com cabines-leito e banheiro", "zh": "豪华卧铺包厢车（带卫生间）", "ja": "リムジン（個室寝台・トイレ付き）", "ko": "리무진 (침대 캐빈, 화장실 있음)", "th": "ลีมูซีน (ห้องนอนส่วนตัว มีห้องน้ำ)", "ru": "Лимузин, спальные кабины с туалетом"}')
ON CONFLICT(id) DO UPDATE SET name = excluded.name, names = excluded.names;
UPDATE trips SET bus_type = 'limo-ghe-ngoi' WHERE bus_type = 'ghe-29';
UPDATE trips SET bus_type = 'limo-ghe-ngoi' WHERE bus_type = 'limo-9';
UPDATE trips SET bus_type = 'limo-giuong-phong' WHERE bus_type = 'giuong-40';
UPDATE trips SET bus_type = 'limo-giuong-phong-wc' WHERE bus_type = 'cabin-22';
DELETE FROM bus_types WHERE id IN ('giuong-40','cabin-22','limo-9','ghe-29') AND id NOT IN (SELECT bus_type FROM trips);
