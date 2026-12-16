-- Ảnh xe Việt Lào do Minh gửi ngày 16/12/2026, nằm sẵn trong public/img/nha-xe. Không ghi đè nếu đã tải ảnh khác trong trang quản trị.
UPDATE operators SET cover_key = '/img/nha-xe/viet-lao.webp' WHERE id = 'viet-lao' AND cover_key IS NULL;
