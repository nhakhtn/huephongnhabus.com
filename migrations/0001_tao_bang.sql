-- Bảng dữ liệu cho trang bán vé. Ảnh lưu trong R2, ở đây chỉ giữ "key" của ảnh (ví dụ: nha-xe/an-phu/logo.jpg).

CREATE TABLE cities (
  id          TEXT PRIMARY KEY,           -- ví dụ: hue, phong-nha
  name        TEXT NOT NULL,
  region      TEXT,
  image_key   TEXT                        -- ảnh đại diện điểm đến (R2)
);

CREATE TABLE operators (
  id          TEXT PRIMARY KEY,           -- ví dụ: an-phu
  name        TEXT NOT NULL,
  rating      REAL,
  phone       TEXT,
  description TEXT,
  logo_key    TEXT,                       -- logo nhà xe (R2)
  cover_key   TEXT,                       -- ảnh xe (R2)
  active      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE bus_types (
  id          TEXT PRIMARY KEY,           -- ví dụ: giuong-40
  name        TEXT NOT NULL,
  image_key   TEXT                        -- ảnh nội thất xe (R2)
);

CREATE TABLE routes (
  id               TEXT PRIMARY KEY,      -- <điểm đi>-<điểm đến>, ví dụ: hue-phong-nha
  from_city        TEXT NOT NULL REFERENCES cities(id),
  to_city          TEXT NOT NULL REFERENCES cities(id),
  distance_km      INTEGER,
  duration_minutes INTEGER,
  description      TEXT,
  image_key        TEXT,                  -- ảnh bìa trang tuyến (R2)
  active           INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE trips (
  id               TEXT PRIMARY KEY,
  route_id         TEXT NOT NULL REFERENCES routes(id),
  operator_id      TEXT NOT NULL REFERENCES operators(id),
  bus_type         TEXT NOT NULL REFERENCES bus_types(id),
  departure        TEXT NOT NULL,         -- HH:MM, giờ chạy hằng ngày
  arrival          TEXT NOT NULL,
  arrives_next_day INTEGER NOT NULL DEFAULT 0,
  duration_minutes INTEGER,
  price            INTEGER NOT NULL,      -- VND
  seats_total      INTEGER,
  pickup           TEXT,
  dropoff          TEXT,
  active           INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX idx_trips_route ON trips(route_id);

CREATE TABLE bookings (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  code           TEXT NOT NULL UNIQUE,    -- mã đơn gửi cho khách
  trip_id        TEXT NOT NULL REFERENCES trips(id),
  travel_date    TEXT NOT NULL,           -- YYYY-MM-DD
  seats          INTEGER NOT NULL DEFAULT 1,
  customer_name  TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  note           TEXT,
  total_price    INTEGER,                 -- VND
  status         TEXT NOT NULL DEFAULT 'moi', -- moi | da_xac_nhan | da_lay_ve | da_huy
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_bookings_status ON bookings(status, created_at);
CREATE INDEX idx_bookings_date ON bookings(travel_date);
