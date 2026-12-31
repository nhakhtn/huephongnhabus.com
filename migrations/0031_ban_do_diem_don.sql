-- Bản đồ điểm đón, trả (Minh Trí, 31/12/2026): toạ độ từng điểm đón, trả do quản trị đặt ghim ở /admin/diem-don/.
-- key = mã thành phố | tên điểm bỏ dấu (src/shared/stops.js, stopKey). Khoá Mapbox, mức phóng to chuyển ảnh vệ tinh
-- lưu ở bảng settings (map_token, map_sat_zoom), sửa ở /admin/ban-do/.
CREATE TABLE IF NOT EXISTS stop_points (
  key        TEXT PRIMARY KEY,
  city       TEXT NOT NULL,
  name       TEXT NOT NULL,
  lat        REAL NOT NULL,
  lon        REAL NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
