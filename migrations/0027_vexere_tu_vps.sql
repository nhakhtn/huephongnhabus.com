-- Chuyến Vexere giờ lấy từ file JSON trên VPS (huephongnhabus_DD-MM-YYYY.json), thêm vài cột:
-- điểm đón, điểm trả, và các thông tin phụ (hạng ghế, giờ xuất bến) dạng JSON.
ALTER TABLE vexere_trips ADD COLUMN pickup_name TEXT;
ALTER TABLE vexere_trips ADD COLUMN dropoff_name TEXT;
ALTER TABLE vexere_trips ADD COLUMN extra TEXT;
-- Token Vexere không còn lưu ở trang nữa.
DELETE FROM vexere_meta WHERE key = 'token';
