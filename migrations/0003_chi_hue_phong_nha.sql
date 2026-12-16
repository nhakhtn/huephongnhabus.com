-- Dữ liệu mẫu, sinh tự động từ src/data/*.json bằng scripts/make-seed.mjs. Không phải dữ liệu thật.

DELETE FROM trips WHERE id NOT IN (SELECT trip_id FROM bookings);
DELETE FROM routes WHERE id NOT IN (SELECT route_id FROM trips);
DELETE FROM operators WHERE id NOT IN (SELECT operator_id FROM trips);
DELETE FROM bus_types WHERE id NOT IN (SELECT bus_type FROM trips);
DELETE FROM cities WHERE id NOT IN (SELECT from_city FROM routes UNION SELECT to_city FROM routes);

INSERT INTO cities (id, name, region) VALUES
  ('hue', 'Huế', 'Thừa Thiên Huế'),
  ('phong-nha', 'Phong Nha', 'Quảng Bình')
ON CONFLICT(id) DO UPDATE SET name = excluded.name, region = excluded.region;

INSERT INTO operators (id, name, rating, phone, description) VALUES
  ('an-phu', 'Nhà xe An Phú (mẫu)', 4.6, '0900 000 001', 'Dữ liệu mẫu. Xe giường nằm đời mới tuyến Huế – Phong Nha.'),
  ('cat-tuong', 'Cát Tường Limousine (mẫu)', 4.8, '0900 000 003', 'Dữ liệu mẫu. Limousine 9 chỗ đón trả tận nơi trong nội thành.'),
  ('dong-xanh', 'Nhà xe Đồng Xanh (mẫu)', 4.2, '0900 000 004', 'Dữ liệu mẫu. Giá mềm, nhiều chuyến trong ngày.'),
  ('gio-lao', 'Gió Lào Express (mẫu)', 4.5, '0900 000 005', 'Dữ liệu mẫu. Tuyến Quảng Bình đi các tỉnh, đón khách tại Phong Nha.')
ON CONFLICT(id) DO UPDATE SET name = excluded.name, rating = excluded.rating, phone = excluded.phone, description = excluded.description;

INSERT INTO bus_types (id, name) VALUES
  ('giuong-40', 'Giường nằm 40 chỗ'),
  ('cabin-22', 'Cabin phòng đôi 22 chỗ'),
  ('limo-9', 'Limousine 9 chỗ'),
  ('ghe-29', 'Ghế ngồi 29 chỗ')
ON CONFLICT(id) DO UPDATE SET name = excluded.name;

INSERT INTO routes (id, from_city, to_city, distance_km, duration_minutes, description) VALUES
  ('hue-phong-nha', 'hue', 'phong-nha', 210, 270, 'Xe khách tuyến Huế đi Phong Nha (Quảng Bình), quãng đường khoảng 210 km. Dữ liệu chuyến dưới đây là dữ liệu mẫu.'),
  ('phong-nha-hue', 'phong-nha', 'hue', 210, 270, 'Xe khách tuyến Phong Nha (Quảng Bình) đi Huế, quãng đường khoảng 210 km. Dữ liệu chuyến dưới đây là dữ liệu mẫu.')
ON CONFLICT(id) DO UPDATE SET from_city = excluded.from_city, to_city = excluded.to_city, distance_km = excluded.distance_km, duration_minutes = excluded.duration_minutes, description = excluded.description;

INSERT INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff) VALUES
  ('hue-phong-nha-1', 'hue-phong-nha', 'an-phu', 'giuong-40', '06:00', '10:45', 0, 285, 260000, 'Bến xe phía Bắc Huế (mẫu)', 'Trung tâm Phong Nha (mẫu)'),
  ('hue-phong-nha-2', 'hue-phong-nha', 'cat-tuong', 'limo-9', '07:30', '11:45', 0, 255, 370000, 'Bến xe phía Bắc Huế (mẫu)', 'Trung tâm Phong Nha (mẫu)'),
  ('hue-phong-nha-3', 'hue-phong-nha', 'dong-xanh', 'ghe-29', '09:00', '14:00', 0, 300, 220000, 'Bến xe phía Bắc Huế (mẫu)', 'Trung tâm Phong Nha (mẫu)'),
  ('hue-phong-nha-4', 'hue-phong-nha', 'gio-lao', 'giuong-40', '11:30', '16:15', 0, 285, 260000, 'Bến xe phía Bắc Huế (mẫu)', 'Trung tâm Phong Nha (mẫu)'),
  ('hue-phong-nha-5', 'hue-phong-nha', 'cat-tuong', 'limo-9', '13:30', '17:45', 0, 255, 370000, 'Bến xe phía Bắc Huế (mẫu)', 'Trung tâm Phong Nha (mẫu)'),
  ('hue-phong-nha-6', 'hue-phong-nha', 'an-phu', 'cabin-22', '15:00', '19:30', 0, 270, 440000, 'Bến xe phía Bắc Huế (mẫu)', 'Trung tâm Phong Nha (mẫu)'),
  ('hue-phong-nha-7', 'hue-phong-nha', 'gio-lao', 'giuong-40', '17:00', '21:45', 0, 285, 260000, 'Bến xe phía Bắc Huế (mẫu)', 'Trung tâm Phong Nha (mẫu)'),
  ('hue-phong-nha-8', 'hue-phong-nha', 'dong-xanh', 'giuong-40', '22:00', '03:00', 1, 300, 270000, 'Bến xe phía Bắc Huế (mẫu)', 'Trung tâm Phong Nha (mẫu)'),
  ('phong-nha-hue-1', 'phong-nha-hue', 'gio-lao', 'giuong-40', '06:30', '11:15', 0, 285, 260000, 'Trung tâm Phong Nha (mẫu)', 'Bến xe phía Bắc Huế (mẫu)'),
  ('phong-nha-hue-2', 'phong-nha-hue', 'cat-tuong', 'limo-9', '08:00', '12:15', 0, 255, 370000, 'Trung tâm Phong Nha (mẫu)', 'Bến xe phía Bắc Huế (mẫu)'),
  ('phong-nha-hue-3', 'phong-nha-hue', 'an-phu', 'giuong-40', '10:00', '14:45', 0, 285, 280000, 'Trung tâm Phong Nha (mẫu)', 'Bến xe phía Bắc Huế (mẫu)'),
  ('phong-nha-hue-4', 'phong-nha-hue', 'dong-xanh', 'ghe-29', '12:30', '17:30', 0, 300, 200000, 'Trung tâm Phong Nha (mẫu)', 'Bến xe phía Bắc Huế (mẫu)'),
  ('phong-nha-hue-5', 'phong-nha-hue', 'cat-tuong', 'limo-9', '14:00', '18:15', 0, 255, 370000, 'Trung tâm Phong Nha (mẫu)', 'Bến xe phía Bắc Huế (mẫu)'),
  ('phong-nha-hue-6', 'phong-nha-hue', 'gio-lao', 'cabin-22', '15:30', '20:00', 0, 270, 440000, 'Trung tâm Phong Nha (mẫu)', 'Bến xe phía Bắc Huế (mẫu)'),
  ('phong-nha-hue-7', 'phong-nha-hue', 'an-phu', 'giuong-40', '18:00', '22:45', 0, 285, 260000, 'Trung tâm Phong Nha (mẫu)', 'Bến xe phía Bắc Huế (mẫu)'),
  ('phong-nha-hue-8', 'phong-nha-hue', 'dong-xanh', 'giuong-40', '21:30', '02:30', 1, 300, 270000, 'Trung tâm Phong Nha (mẫu)', 'Bến xe phía Bắc Huế (mẫu)')
ON CONFLICT(id) DO UPDATE SET route_id = excluded.route_id, operator_id = excluded.operator_id, bus_type = excluded.bus_type, departure = excluded.departure, arrival = excluded.arrival, arrives_next_day = excluded.arrives_next_day, duration_minutes = excluded.duration_minutes, price = excluded.price, pickup = excluded.pickup, dropoff = excluded.dropoff;
