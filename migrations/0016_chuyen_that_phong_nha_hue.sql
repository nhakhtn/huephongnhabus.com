-- Chuyến thật Phong Nha → Huế do Minh gửi ngày 16/12/2026 (ảnh chụp chuyến ngày 24/12), chạy hằng ngày. Giá là giá "Từ".
-- Không có Thành Liên Buslines (Minh chọn không thêm). Tân Quang Dũng không có chuyến chiều này trong ảnh.
-- Bỏ 8 chuyến mẫu của tuyến này (tắt nếu đã có đơn đặt vé, để giữ đơn).
UPDATE trips SET active = 0 WHERE route_id = 'phong-nha-hue' AND id IN ('phong-nha-hue-1','phong-nha-hue-2','phong-nha-hue-3','phong-nha-hue-4','phong-nha-hue-5','phong-nha-hue-6','phong-nha-hue-7','phong-nha-hue-8') AND id IN (SELECT trip_id FROM bookings);
DELETE FROM trips WHERE route_id = 'phong-nha-hue' AND id IN ('phong-nha-hue-1','phong-nha-hue-2','phong-nha-hue-3','phong-nha-hue-4','phong-nha-hue-5','phong-nha-hue-6','phong-nha-hue-7','phong-nha-hue-8') AND id NOT IN (SELECT trip_id FROM bookings);

INSERT INTO trips (id, route_id, operator_id, bus_type, departure, arrival, arrives_next_day, duration_minutes, price, pickup, dropoff, active) VALUES
  ('phong-nha-hue-viet-lao-1630', 'phong-nha-hue', 'viet-lao', 'limo-giuong-phong', '16:30', '20:00', 0, 210, 250000, 'Khách sạn Thành Phát (Phong Nha)', 'Văn Phòng Huế Nguyễn Hoàng hoặc Bến xe Nguyễn Hoàng', 1),
  ('phong-nha-hue-hm-happycar-0800', 'phong-nha-hue', 'hm-happycar', 'limo-giuong-phong', '08:00', '12:30', 0, 270, 300000, 'Khách sạn Thành Phát (Phong Nha), đón tận nơi', 'Bến xe Nguyễn Hoàng (Huế)', 1),
  ('phong-nha-hue-hm-happycar-1030', 'phong-nha-hue', 'hm-happycar', 'limo-giuong-phong', '10:30', '15:00', 0, 270, 300000, 'Khách sạn Thành Phát (Phong Nha), đón tận nơi', 'Bến xe Nguyễn Hoàng (Huế)', 1),
  ('phong-nha-hue-hm-happycar-1230', 'phong-nha-hue', 'hm-happycar', 'limo-giuong-phong', '12:30', '17:00', 0, 270, 300000, 'Khách sạn Thành Phát (Phong Nha), đón tận nơi', 'Bến xe Nguyễn Hoàng (Huế)', 1),
  ('phong-nha-hue-hm-happycar-1500', 'phong-nha-hue', 'hm-happycar', 'limo-giuong-phong', '15:00', '19:30', 0, 270, 300000, 'Khách sạn Thành Phát (Phong Nha), đón tận nơi', 'Bến xe Nguyễn Hoàng (Huế)', 1),
  ('phong-nha-hue-hm-happycar-1600', 'phong-nha-hue', 'hm-happycar', 'limo-giuong-phong', '16:00', '20:30', 0, 270, 300000, 'Khách sạn Thành Phát (Phong Nha), đón tận nơi', 'Bến xe Nguyễn Hoàng (Huế)', 1),
  ('phong-nha-hue-hm-happycar-2000', 'phong-nha-hue', 'hm-happycar', 'limo-giuong-phong', '20:00', '00:30', 1, 270, 300000, 'Khách sạn Thành Phát (Phong Nha), đón tận nơi', 'Bến xe Nguyễn Hoàng (Huế)', 1),
  ('phong-nha-hue-hm-happycar-2330', 'phong-nha-hue', 'hm-happycar', 'limo-giuong-phong', '23:30', '04:00', 1, 270, 300000, 'Khách sạn Thành Phát (Phong Nha), đón tận nơi', 'Bến xe Nguyễn Hoàng (Huế)', 1),
  ('phong-nha-hue-thanh-thuy-1300', 'phong-nha-hue', 'thanh-thuy', 'limo-ghe-ngoi', '13:00', '16:45', 0, 225, 350000, 'Central Backpackers Hostel - Phong Nha, đón tận nơi', 'Vincom Plaza Huế, trả tận nơi', 1),
  ('phong-nha-hue-thanh-thuy-1400', 'phong-nha-hue', 'thanh-thuy', 'limo-ghe-ngoi', '14:00', '17:45', 0, 225, 350000, 'Central Backpackers Hostel - Phong Nha, đón tận nơi', 'Vincom Plaza Huế, trả tận nơi', 1),
  ('phong-nha-hue-thanh-thuy-1500', 'phong-nha-hue', 'thanh-thuy', 'limo-ghe-ngoi', '15:00', '18:45', 0, 225, 350000, 'Central Backpackers Hostel - Phong Nha, đón tận nơi', 'Vincom Plaza Huế, trả tận nơi', 1),
  ('phong-nha-hue-hk-buslines-0300', 'phong-nha-hue', 'hk-buslines', 'limo-giuong-phong-wc', '03:00', '07:00', 0, 240, 400000, 'Khách sạn Thượng Hải', 'Văn phòng Huế', 1),
  ('phong-nha-hue-hk-buslines-0430', 'phong-nha-hue', 'hk-buslines', 'limo-giuong-phong-wc', '04:30', '08:30', 0, 240, 600000, 'Khách sạn Thượng Hải', 'Văn phòng Huế', 1),
  ('phong-nha-hue-hk-buslines-0500', 'phong-nha-hue', 'hk-buslines', 'limo-giuong-phong-wc', '05:00', '09:00', 0, 240, 350000, 'Khách sạn Thượng Hải', 'Văn phòng Huế', 1),
  ('phong-nha-hue-hk-buslines-1600', 'phong-nha-hue', 'hk-buslines', 'limo-giuong-phong-wc', '16:00', '20:00', 0, 240, 350000, 'Khách sạn Thượng Hải', 'Văn phòng Huế', 1),
  ('phong-nha-hue-g8-sapa-open-tour-1420', 'phong-nha-hue', 'g8-sapa-open-tour', 'limo-giuong-phong', '14:20', '19:05', 0, 285, 350000, 'Thành Phát Hotel', 'VP Huế - 45 Lê Lợi', 1),
  ('phong-nha-hue-g8-sapa-open-tour-1500', 'phong-nha-hue', 'g8-sapa-open-tour', 'limo-giuong-phong', '15:00', '19:00', 0, 240, 350000, 'Thành Phát Hotel', 'VP Huế - 45 Lê Lợi', 1),
  ('phong-nha-hue-tnt-travel-bus-0230', 'phong-nha-hue', 'tnt-travel-bus', 'limo-giuong-phong', '02:30', '06:00', 0, 210, 370000, 'TNT Travel - Phong Nha', '38 Trần Cao Vân', 1),
  ('phong-nha-hue-tnt-travel-bus-0430', 'phong-nha-hue', 'tnt-travel-bus', 'limo-giuong-phong', '04:30', '08:00', 0, 210, 370000, 'TNT Travel - Phong Nha', '38 Trần Cao Vân', 1),
  ('phong-nha-hue-tnt-travel-bus-0530', 'phong-nha-hue', 'tnt-travel-bus', 'limo-giuong-phong', '05:30', '09:00', 0, 210, 370000, 'TNT Travel - Phong Nha', '38 Trần Cao Vân', 1),
  ('phong-nha-hue-tnt-travel-bus-1630', 'phong-nha-hue', 'tnt-travel-bus', 'limo-giuong-phong', '16:30', '20:00', 0, 210, 370000, 'TNT Travel - Phong Nha', '38 Trần Cao Vân', 1)
ON CONFLICT(id) DO UPDATE SET operator_id = excluded.operator_id, bus_type = excluded.bus_type, departure = excluded.departure, arrival = excluded.arrival, arrives_next_day = excluded.arrives_next_day, duration_minutes = excluded.duration_minutes, price = excluded.price, pickup = excluded.pickup, dropoff = excluded.dropoff, active = 1;
