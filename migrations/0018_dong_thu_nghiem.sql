-- Trang chưa ra mắt: hiện dòng "đang thử nghiệm" ở đầu trang.
-- Chỉ đổi khi dòng thông báo đang trống, không đè lên chỗ đã sửa trong trang quản trị.
-- Khi ra mắt, xóa nội dung dòng thông báo trong trang quản trị.
UPDATE settings SET value = 'Trang đang thử nghiệm, chưa nhận đặt vé.' WHERE key = 'notice' AND value = '';
UPDATE settings SET value = 'This site is in testing and is not taking bookings yet.' WHERE key = 'notice_en' AND value = '';
