-- Trang khách hiện chuyến Vexere theo ngày (worker/schedule.js). Khách đặt chuyến Vexere không khớp chuyến nào
-- trên trang thì đơn cần một trip_id có thật (bookings.trip_id tham chiếu trips): tạo nhà xe "Vexere" và một chuyến
-- giữ chỗ cho mỗi chiều, đều tắt, không hiện trên trang khách và ẩn trong trang quản trị. Chi tiết chuyến nằm ở trip_info của đơn.
INSERT OR IGNORE INTO operators (id, name, rating, phone, description, active)
  VALUES ('vexere', 'Vexere (giữ chỗ cho đơn chuyến Vexere)', NULL, '', 'Không sửa, không xoá: dùng cho đơn đặt chuyến lấy từ Vexere.', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-hue-phong-nha', 'hue-phong-nha', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
INSERT OR IGNORE INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active)
  VALUES ('vexere-phong-nha-hue', 'phong-nha-hue', 'vexere', (SELECT id FROM bus_types ORDER BY id LIMIT 1), '00:00', '00:00', 0, 0, 0, '', '', 0);
