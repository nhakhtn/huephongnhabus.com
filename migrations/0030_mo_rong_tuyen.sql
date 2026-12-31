-- Mở rộng tuyến từ Hội An tới Ninh Bình (Minh Trí, 31/12/2026): thêm Đà Nẵng, Hội An, Ninh Bình và 16 chiều mới
-- giữa Hội An, Đà Nẵng, Huế, Phong Nha, Ninh Bình (bỏ Đà Nẵng ⇄ Hội An). Chuyến lấy từ Vexere (scripts/huephongnha.py).
-- Quãng đường, thời gian là ước tính đường bộ; trang dùng giờ thật của Vexere khi có.
INSERT INTO cities (id, name, region) VALUES
  ('da-nang', 'Đà Nẵng', 'Đà Nẵng'),
  ('hoi-an', 'Hội An', 'Quảng Nam'),
  ('ninh-binh', 'Ninh Bình', 'Ninh Bình')
ON CONFLICT(id) DO NOTHING;

INSERT INTO routes (id, from_city, to_city, distance_km, duration_minutes, description) VALUES
  ('hue-da-nang', 'hue', 'da-nang', 100, 165, 'Xe khách tuyến Huế đi Đà Nẵng, quãng đường khoảng 100 km.'),
  ('da-nang-hue', 'da-nang', 'hue', 100, 165, 'Xe khách tuyến Đà Nẵng đi Huế, quãng đường khoảng 100 km.'),
  ('hue-hoi-an', 'hue', 'hoi-an', 130, 210, 'Xe khách tuyến Huế đi Hội An, quãng đường khoảng 130 km.'),
  ('hoi-an-hue', 'hoi-an', 'hue', 130, 210, 'Xe khách tuyến Hội An đi Huế, quãng đường khoảng 130 km.'),
  ('hue-ninh-binh', 'hue', 'ninh-binh', 560, 660, 'Xe khách tuyến Huế đi Ninh Bình, quãng đường khoảng 560 km.'),
  ('ninh-binh-hue', 'ninh-binh', 'hue', 560, 660, 'Xe khách tuyến Ninh Bình đi Huế, quãng đường khoảng 560 km.'),
  ('phong-nha-da-nang', 'phong-nha', 'da-nang', 290, 390, 'Xe khách tuyến Phong Nha (Quảng Bình) đi Đà Nẵng, quãng đường khoảng 290 km.'),
  ('da-nang-phong-nha', 'da-nang', 'phong-nha', 290, 390, 'Xe khách tuyến Đà Nẵng đi Phong Nha (Quảng Bình), quãng đường khoảng 290 km.'),
  ('phong-nha-hoi-an', 'phong-nha', 'hoi-an', 320, 450, 'Xe khách tuyến Phong Nha (Quảng Bình) đi Hội An, quãng đường khoảng 320 km.'),
  ('hoi-an-phong-nha', 'hoi-an', 'phong-nha', 320, 450, 'Xe khách tuyến Hội An đi Phong Nha (Quảng Bình), quãng đường khoảng 320 km.'),
  ('phong-nha-ninh-binh', 'phong-nha', 'ninh-binh', 450, 540, 'Xe khách tuyến Phong Nha (Quảng Bình) đi Ninh Bình, quãng đường khoảng 450 km.'),
  ('ninh-binh-phong-nha', 'ninh-binh', 'phong-nha', 450, 540, 'Xe khách tuyến Ninh Bình đi Phong Nha (Quảng Bình), quãng đường khoảng 450 km.'),
  ('da-nang-ninh-binh', 'da-nang', 'ninh-binh', 660, 780, 'Xe khách tuyến Đà Nẵng đi Ninh Bình, quãng đường khoảng 660 km.'),
  ('ninh-binh-da-nang', 'ninh-binh', 'da-nang', 660, 780, 'Xe khách tuyến Ninh Bình đi Đà Nẵng, quãng đường khoảng 660 km.'),
  ('hoi-an-ninh-binh', 'hoi-an', 'ninh-binh', 690, 840, 'Xe khách tuyến Hội An đi Ninh Bình, quãng đường khoảng 690 km.'),
  ('ninh-binh-hoi-an', 'ninh-binh', 'hoi-an', 690, 840, 'Xe khách tuyến Ninh Bình đi Hội An, quãng đường khoảng 690 km.')
ON CONFLICT(id) DO NOTHING;

-- Chuyến giữ chỗ cho đơn đặt chuyến Vexere của từng chiều mới (giống migration 0028: tắt, không hiện trên trang).
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-hue-da-nang', 'hue-da-nang', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-da-nang-hue', 'da-nang-hue', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-hue-hoi-an', 'hue-hoi-an', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-hoi-an-hue', 'hoi-an-hue', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-hue-ninh-binh', 'hue-ninh-binh', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-ninh-binh-hue', 'ninh-binh-hue', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-phong-nha-da-nang', 'phong-nha-da-nang', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-da-nang-phong-nha', 'da-nang-phong-nha', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-phong-nha-hoi-an', 'phong-nha-hoi-an', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-hoi-an-phong-nha', 'hoi-an-phong-nha', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-phong-nha-ninh-binh', 'phong-nha-ninh-binh', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-ninh-binh-phong-nha', 'ninh-binh-phong-nha', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-da-nang-ninh-binh', 'da-nang-ninh-binh', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-ninh-binh-da-nang', 'ninh-binh-da-nang', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-hoi-an-ninh-binh', 'hoi-an-ninh-binh', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-ninh-binh-hoi-an', 'ninh-binh-hoi-an', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);

-- Đặt chuyến Vexere: tìm chiều theo mã chuyến (worker/booking.js) thay vì đọc lần lượt 18 chiều
CREATE INDEX IF NOT EXISTS idx_vexere_trips_key ON vexere_trips (trip_key);
