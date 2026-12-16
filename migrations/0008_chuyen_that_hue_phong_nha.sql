-- Chuyến thật Huế → Phong Nha do Minh gửi ngày 16/12/2026 (ảnh chụp từ tài khoản đại lý, chuyến ngày 24/12), chạy hằng ngày. Giá là giá "Từ".
-- Tên có dấu … là tên bị cắt trên ảnh, sửa trong trang quản trị.
-- Bỏ 8 chuyến mẫu của tuyến này (tắt nếu đã có đơn đặt vé, để giữ đơn).
UPDATE trips SET active = 0 WHERE route_id = 'hue-phong-nha' AND id IN ('hue-phong-nha-1','hue-phong-nha-2','hue-phong-nha-3','hue-phong-nha-4','hue-phong-nha-5','hue-phong-nha-6','hue-phong-nha-7','hue-phong-nha-8') AND id IN (SELECT trip_id FROM bookings);
DELETE FROM trips WHERE route_id = 'hue-phong-nha' AND id IN ('hue-phong-nha-1','hue-phong-nha-2','hue-phong-nha-3','hue-phong-nha-4','hue-phong-nha-5','hue-phong-nha-6','hue-phong-nha-7','hue-phong-nha-8') AND id NOT IN (SELECT trip_id FROM bookings);

INSERT INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active) VALUES
  ('hue-phong-nha-g8-sapa-open-tour-1030', 'hue-phong-nha', 'g8-sapa-open-tour', 'limo-giuong-phong', '10:30', '15:15', 0, 285, 350000, 'VP Huế - 45 Lê Lợi', 'Thành Phát Hotel', 1),
  ('hue-phong-nha-hm-happycar-0130', 'hue-phong-nha', 'hm-happycar', 'limo-giuong-phong', '01:30', '06:00', 0, 270, 320000, 'Bến xe Nguyễn Hoàng', 'Khách sạn Thành Phát (Phong Nha)', 1),
  ('hue-phong-nha-hm-happycar-0230', 'hue-phong-nha', 'hm-happycar', 'limo-giuong-phong', '02:30', '07:00', 0, 270, 330000, 'Bến xe Nguyễn Hoàng', 'Khách sạn Thành Phát (Phong Nha)', 1),
  ('hue-phong-nha-hm-happycar-1030', 'hue-phong-nha', 'hm-happycar', 'limo-giuong-phong', '10:30', '15:00', 0, 270, 320000, 'Bến xe Nguyễn Hoàng', 'Khách sạn Thành Phát (Phong Nha), trả tận nơi', 1),
  ('hue-phong-nha-hm-happycar-1130', 'hue-phong-nha', 'hm-happycar', 'limo-giuong-phong', '11:30', '16:00', 0, 270, 320000, 'Bến xe Nguyễn Hoàng', 'Khách sạn Thành Phát (Phong Nha), trả tận nơi', 1),
  ('hue-phong-nha-hm-happycar-1230', 'hue-phong-nha', 'hm-happycar', 'limo-giuong-phong', '12:30', '17:00', 0, 270, 330000, 'Bến xe Nguyễn Hoàng', 'Khách sạn Thành Phát (Phong Nha)', 1),
  ('hue-phong-nha-hm-happycar-1430', 'hue-phong-nha', 'hm-happycar', 'limo-giuong-phong', '14:30', '19:00', 0, 270, 330000, 'Bến xe Nguyễn Hoàng', 'Khách sạn Thành Phát (Phong Nha)', 1),
  ('hue-phong-nha-hm-happycar-2030', 'hue-phong-nha', 'hm-happycar', 'limo-giuong-phong', '20:30', '01:00', 1, 270, 330000, 'Bến xe Nguyễn Hoàng', 'Khách sạn Thành Phát (Phong Nha)', 1),
  ('hue-phong-nha-hk-buslines-0000', 'hue-phong-nha', 'hk-buslines', 'limo-giuong-phong-wc', '00:00', '04:00', 0, 240, 300000, 'Văn phòng Huế', 'Khách sạn Thượng…', 1),
  ('hue-phong-nha-hk-buslines-0830', 'hue-phong-nha', 'hk-buslines', 'limo-giuong-phong-wc', '08:30', '12:30', 0, 240, 350000, 'Văn phòng Huế', 'Khách sạn Thượng…', 1),
  ('hue-phong-nha-hk-buslines-2000', 'hue-phong-nha', 'hk-buslines', 'limo-giuong-phong-wc', '20:00', '00:00', 1, 240, 300000, 'Văn phòng Huế', 'Khách sạn Thượng…', 1),
  ('hue-phong-nha-hk-buslines-2130', 'hue-phong-nha', 'hk-buslines', 'limo-giuong-phong-wc', '21:30', '01:30', 1, 240, 300000, 'Văn phòng Huế', 'Khách sạn Thượng…', 1),
  ('hue-phong-nha-hk-buslines-2230', 'hue-phong-nha', 'hk-buslines', 'limo-giuong-phong-wc', '22:30', '02:30', 1, 240, 300000, 'Văn phòng Huế', 'Khách sạn Thượng…', 1),
  ('hue-phong-nha-hk-buslines-2330', 'hue-phong-nha', 'hk-buslines', 'limo-giuong-phong-wc', '23:30', '03:30', 1, 240, 300000, 'Văn phòng Huế', 'Khách sạn Thượng…', 1),
  ('hue-phong-nha-tnt-travel-bus-1300', 'hue-phong-nha', 'tnt-travel-bus', 'limo-giuong-phong', '13:00', '17:00', 0, 240, 370000, '38 Trần Cao Vân', 'TNT Travel - Phong…', 1),
  ('hue-phong-nha-tnt-travel-bus-1550', 'hue-phong-nha', 'tnt-travel-bus', 'limo-giuong-phong', '15:50', '19:50', 0, 240, 370000, '38 Trần Cao Vân', 'TNT Travel - Phong…', 1),
  ('hue-phong-nha-tnt-travel-bus-1900', 'hue-phong-nha', 'tnt-travel-bus', 'limo-giuong-phong', '19:00', '23:00', 0, 240, 370000, '38 Trần Cao Vân', 'TNT Travel - Phong…', 1),
  ('hue-phong-nha-tnt-travel-bus-2200', 'hue-phong-nha', 'tnt-travel-bus', 'limo-giuong-phong', '22:00', '02:00', 1, 240, 370000, '38 Trần Cao Vân', 'TNT Travel - Phong…', 1),
  ('hue-phong-nha-thanh-thuy-0800', 'hue-phong-nha', 'thanh-thuy', 'limo-ghe-ngoi', '08:00', '11:45', 0, 225, 350000, 'Vincom Plaza Huế, đón tận nơi', 'Central Backpacker…, trả tận nơi', 1),
  ('hue-phong-nha-thanh-thuy-0900', 'hue-phong-nha', 'thanh-thuy', 'limo-ghe-ngoi', '09:00', '12:45', 0, 225, 350000, 'Vincom Plaza Huế, đón tận nơi', 'Central Backpacker…, trả tận nơi', 1),
  ('hue-phong-nha-thanh-thuy-1000', 'hue-phong-nha', 'thanh-thuy', 'limo-ghe-ngoi', '10:00', '13:45', 0, 225, 350000, 'Vincom Plaza Huế, đón tận nơi', 'Central Backpacker…, trả tận nơi', 1),
  ('hue-phong-nha-tan-quang-dung-0600', 'hue-phong-nha', 'tan-quang-dung', 'limo-giuong-phong-wc', '06:00', '10:30', 0, 270, 250000, 'Văn phòng Huế', 'Văn phòng Phong Nha', 1),
  ('hue-phong-nha-tan-quang-dung-2000', 'hue-phong-nha', 'tan-quang-dung', 'limo-giuong-phong-wc', '20:00', '00:30', 1, 270, 250000, 'Văn phòng Huế', 'Văn phòng Phong Nha', 1),
  ('hue-phong-nha-viet-lao-1115', 'hue-phong-nha', 'viet-lao', 'limo-giuong-phong', '11:15', '15:30', 0, 255, 250000, 'Bến xe Nguyễn Hoàng hoặc Văn phòng Huế Ng…, đón tận nơi', 'Khách sạn Thành Phát (Phong Nha)', 1)
ON CONFLICT(id) DO UPDATE SET operator_id = excluded.operator_id, bus_type = excluded.bus_type, departure = excluded.departure, arrival = excluded.arrival, arrives_next_day = excluded.arrives_next_day, duration_minutes = excluded.duration_minutes, price = excluded.price, pickup = excluded.pickup, dropoff = excluded.dropoff, active = 1;
