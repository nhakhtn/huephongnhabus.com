-- Cài đặt chung (dòng thông báo đầu trang...), tin nhắn từ form liên hệ, và nhật ký đăng nhập sai để chặn dò mật khẩu.

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);
INSERT INTO settings (key, value) VALUES
  ('notice', 'Trang đang chạy thử với dữ liệu mẫu. Giờ chạy, giá vé và nhà xe chưa phải thông tin thật.')
ON CONFLICT(key) DO NOTHING;

CREATE TABLE contact_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  email      TEXT,
  message    TEXT NOT NULL,
  ip         TEXT,
  is_read    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_contact_created ON contact_messages(created_at);
CREATE INDEX idx_contact_ip ON contact_messages(ip, created_at);

CREATE TABLE login_attempts (
  ip         TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_login_ip ON login_attempts(ip, created_at);
