-- Chuyến lấy tự động từ Vexere (worker/vexere.js), cập nhật 2 tiếng một lần bằng Cron.
-- Tách riêng khỏi bảng trips (chuyến nhập tay trong /admin/), chưa hiện trên trang khách.

CREATE TABLE IF NOT EXISTS vexere_trips (
  direction        TEXT    NOT NULL,  -- 'hue-phongnha' hoặc 'phongnha-hue'
  travel_date      TEXT    NOT NULL,  -- YYYY-MM-DD (giờ Việt Nam)
  trip_key         TEXT    NOT NULL,  -- idIndex của Vexere (thêm #i nếu một tuyến có nhiều giờ)
  company_id       INTEGER,
  company_name     TEXT,
  route_id         INTEGER,
  route_name       TEXT,
  dep_time         TEXT,              -- HH:MM
  arr_time         TEXT,              -- HH:MM nếu Vexere có trả
  vehicle_type     TEXT,
  price            INTEGER,           -- giá đang bán (VND)
  price_original   INTEGER,           -- giá gốc nếu có giảm giá
  available_seats  INTEGER,
  total_seats      INTEGER,
  status           TEXT,              -- 'available' | 'full'
  run_id           TEXT    NOT NULL,  -- lần cập nhật gần nhất thấy chuyến này
  updated_at       TEXT    NOT NULL,  -- ISO, UTC
  PRIMARY KEY (direction, travel_date, trip_key)
);

CREATE INDEX IF NOT EXISTS idx_vexere_trips_lookup ON vexere_trips (direction, travel_date, dep_time);

-- Token Vexere và khoá chống chạy trùng.
CREATE TABLE IF NOT EXISTS vexere_meta (
  key         TEXT PRIMARY KEY,
  value       TEXT,
  updated_at  TEXT
);

-- Nhật ký các lần cập nhật (giữ 200 lần gần nhất).
CREATE TABLE IF NOT EXISTS vexere_runs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id       TEXT,
  trigger      TEXT,      -- 'cron' | 'tay'
  started_at   TEXT,
  finished_at  TEXT,
  ok           INTEGER,
  trips_saved  INTEGER,
  requests     INTEGER,
  message      TEXT
);
