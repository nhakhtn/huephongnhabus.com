-- Tên điểm trả Minh bổ sung và ảnh xe HM Happycar (16/12/2026).
UPDATE trips SET dropoff = 'Khách sạn Thượng Hải' WHERE route_id = 'hue-phong-nha' AND dropoff = 'Khách sạn Thượng…';
UPDATE trips SET dropoff = 'TNT Travel - Phong Nha' WHERE route_id = 'hue-phong-nha' AND dropoff = 'TNT Travel - Phong…';
UPDATE trips SET dropoff = 'Central Backpackers Hostel - Phong Nha, trả tận nơi' WHERE route_id = 'hue-phong-nha' AND dropoff = 'Central Backpacker…, trả tận nơi';
UPDATE operators SET cover_key = '/img/nha-xe/hm-happycar.webp' WHERE id = 'hm-happycar' AND cover_key IS NULL;
