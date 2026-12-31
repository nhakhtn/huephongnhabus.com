# huephongnhabus.com

Trang bán vé xe khách tuyến **Huế ⇄ Phong Nha**, làm bằng [Astro](https://astro.build) và chạy trên Cloudflare Workers.

- Trang được dựng sẵn thành HTML (tốt cho SEO).
- Khi khách mở trang, Worker điền giờ chạy, giá vé, dòng thông báo **thật từ D1**, nên sửa trong trang quản trị là trang khách đổi ngay, không cần build lại.
- Nút "Đặt chỗ" hiện hướng dẫn gọi hotline hoặc nhắn Zalo.

## Trang đang phát triển: `/dangphattrien/` (31/12/2026)

Thử trước khi đưa vào trang thật (Minh Trí duyệt rồi mới áp vào trang chủ, trang tuyến). Không công khai: thẻ `noindex` và header `x-robots-tag`, không có trong sitemap, IndexNow, menu, llms.txt, API. `/dangphatrien/` chuyển về đây.

- `/dangphattrien/` (tiếng Anh), `/dangphattrien/vi/` (tiếng Việt): bản đồ điểm đón, trả (`src/components/StopMap.astro`, dữ liệu `/api/map`) và danh sách chuyến các tuyến mới (`/api/dev/trips`).
- Tuyến mới: 16 chiều giữa Hội An, Đà Nẵng, Huế, Phong Nha, Ninh Bình (bỏ Đà Nẵng ⇄ Hội An) trong `src/data/routes-dev.json` và D1 (migration 0030). Trang thật (`live.routes`) bỏ các tuyến này; chỉ `/dangphattrien/` và `/api/map` dùng `live.allRoutes`.
- Quản trị riêng: `/dangphattrien/admin/` (cùng mật khẩu `ADMIN_PASSWORD`, đăng nhập riêng): Bản đồ, Điểm đón trả, Chuyến Vexere mọi chiều (`worker/dev-admin.js`). `/admin/` của trang thật giữ như cũ, ẩn tuyến mới.
- Bản đồ: có khoá Mapbox (`/dangphattrien/admin/ban-do/`, khoá công khai `pk.`, lưu D1 bảng settings `map_token`) thì dùng Mapbox, phóng to tới mức `map_sat_zoom` thì chuyển ảnh vệ tinh; không có khoá hoặc khoá lỗi thì MapLibre + OpenFreeMap (miễn phí). Toạ độ điểm đón, trả: `/dangphattrien/admin/diem-don/` đặt ghim từng điểm (bảng `stop_points`, migration 0031); điểm chưa có ghim gom ở ghim giữa thành phố. Không dùng dịch vụ tìm toạ độ trả phí.
- Đưa lên trang thật khi duyệt: chuyển tuyến từ `routes-dev.json` sang `routes.json` (thành trang tuyến, sitemap, API), thêm trang bản đồ vào `PAGES` (`src/i18n/langs.js`) dùng `StopMap`.
- Mã điểm Vexere (`scripts/huephongnha.py`): Huế 57, Phong Nha 114261, Đà Nẵng 15, Hội An 580, Ninh Bình 42. Mã chiều: bỏ gạch trong mã điểm (`phong-nha-hoi-an` → `phongnha-hoian`).

## Trang quản trị: `/admin/`

Đăng nhập bằng mật khẩu, rồi:

- **Chuyến xe**: thêm, sửa, tắt/bật, nhân bản, xóa chuyến của từng chiều. Chuyến tắt không hiện trên trang khách.
- **Nhà xe**, **Loại xe**: thêm, sửa; tắt nhà xe thì mọi chuyến của nhà xe đó ẩn.
- **Dòng thông báo đầu trang**: sửa ở trang Tổng quan; để trống là ẩn.
- **Tin nhắn**: lời nhắn khách gửi từ trang Liên hệ.
- **Vexere**: chuyến Huế ⇄ Phong Nha của mọi nhà xe trên Vexere (15 ngày tới), nút "Cập nhật ngay" và xem dữ liệu gốc. Trang khách hiện các chuyến này theo ngày (xem mục Chuyến theo ngày bên dưới). Vexere chặn IP Cloudflare, nên VPS (thư mục `/root/tao_klook`, ghi vào `/var/www/klook`) chạy `scripts/huephongnha.py` 2 tiếng một lần, lấy lại chiều nào tới hạn (Huế ⇄ Phong Nha: 3 ngày gần 6 tiếng, 4 ngày sau 12 tiếng, 8 ngày xa 24 tiếng; chiều khác gấp đôi), tối đa 30 lượt gọi Vexere mỗi lần, ghi mỗi ngày một file `huephongnhabus_DD-MM-YYYY.json` vào thư mục https://klook.nicesupport.net/klook/. Worker đọc các file đó mỗi giờ ở phút 20 (cron `20 * * * *`), bỏ qua file chưa đổi. Ngày sau ngày xa nhất đã có thì `getVexereTrips` dùng chuyến của ngày xa nhất (ghế chưa rõ, `estimated: true`). Code ở `worker/vexere.js`, bảng `vexere_trips` (migration 0026, 0027).

Đặt mật khẩu: thêm secret `ADMIN_PASSWORD` trong GitHub (Settings → Secrets and variables → Actions), rồi chạy lại Action deploy. Action chuyển mật khẩu sang Worker. Đổi mật khẩu thì mọi phiên đăng nhập cũ hết hiệu lực. Sai mật khẩu 10 lần trong 15 phút sẽ bị chặn 15 phút.

## Chạy trên máy

```bash
npm install
npm run dev               # chỉ trang tĩnh, http://localhost:4321
npm run db:migrate:local  # tạo D1 trên máy
npm run dev:worker        # trang + Worker + D1 trên máy, http://localhost:8787
```

Muốn thử trang quản trị trên máy, tạo file `.dev.vars` (không đưa lên Git) với dòng `ADMIN_PASSWORD="mật khẩu thử"`.

Cần Node 22.23.4 trở lên.

## Chuyến theo ngày (trang chủ, trang chiều xe)

- Khách chọn ngày đi (mặc định hôm nay, giờ Việt Nam; tối đa 180 ngày tới). Đổi ngày thì trang gọi `/api/trips` và thay danh sách, địa chỉ thêm `?date=YYYY-MM-DD`.
- Chỗ có ô ngày: ô tìm chuyến đầu trang chủ (chiều + ngày, mở trang chiều xe đúng ngày), danh sách chuyến trang chủ, trang chiều xe, trang Các chiều xe, cuối mỗi bài hướng dẫn. Thẻ chiều xe đổi số chuyến, giờ sớm nhất, giá từ theo ngày và dẫn tới đúng ngày. Hộp đặt chỗ lấy ngày của danh sách, không sửa riêng.
- Nguồn: chuyến Vexere của ngày đó (`vexere_trips`). Chiều nào ngày đó chưa có chuyến Vexere thì dùng lịch chạy hằng ngày ở mục **Chuyến xe**.
- Hôm nay chỉ hiện chuyến chưa chạy. Chuyến hết chỗ, chuyến của nhà xe đã tắt trong **Nhà xe** thì ẩn. Ngày sau 15 ngày VPS lấy: dùng lịch ngày xa nhất, không hiện số chỗ, có dòng ghi chú.
- Tên nhà xe Vexere trùng tên nhà xe trên trang thì thẻ chuyến dùng ảnh, điểm đánh giá của nhà xe đó.
- Khách đặt chuyến Vexere: đơn lưu chuyến trên trang cùng nhà xe cùng giờ nếu có, không thì chuyến giữ chỗ `vexere-<tuyến>` (migration 0028); chi tiết chuyến ở dòng Chuyến của đơn.
- Code: `worker/schedule.js`, `src/components/DateBar.astro`, `src/shared/datebar.js`.

## Cho AI tìm và đặt chỗ (ChatGPT, Gemini, Claude...)

- **Câu hỏi nhanh có số liệu** (`src/shared/quickfacts.js`): "Xe Huế đi Phong Nha mất bao lâu?", "Vé giá bao nhiêu?" ở trang chủ, trang Hỏi đáp, trang chiều xe, đủ 11 ngôn ngữ. Worker điền thời gian, số chuyến, giờ sớm nhất/muộn nhất, giá thấp nhất/cao nhất của ngày đang xem; bản build chỉ có quãng đường và thời gian tuyến. Không có giá thì câu trả lời mời gọi hỏi, không bịa giá.
- **Dữ liệu có cấu trúc (JSON-LD)**: trang chủ có WebSite, TravelAgency (giá từng chiều), FAQPage; trang chiều xe có BusTrip theo ngày (giờ đi, giờ đến, giá, link mở sẵn hộp đặt chỗ) và FAQPage; trang Hỏi đáp gộp câu hỏi nhanh với câu hỏi trong quản trị. Số điện thoại mẫu không đưa vào.
- **`/llms.txt`**: tóm tắt trang bằng chữ trơn cho AI (tuyến, thời gian, giá và số chuyến 7 ngày tới từ D1, nhà xe, câu hỏi thường gặp, cách đặt, liên kết). Dòng thông báo đầu trang (tiếng Anh) cũng hiện ở đây.
- **API cho trợ lý AI** (`worker/agent.js`, mô tả ở `/openapi.json`):
  - `GET /api/v1/trips?date=YYYY-MM-DD&route=hue-phong-nha&lang=en`: chuyến của ngày (JSON), có `book_url` mở sẵn hộp đặt chỗ.
  - `POST /api/v1/bookings` (JSON): yêu cầu đặt chỗ, đi đúng luồng của hộp đặt chỗ (đơn Chờ duyệt, nhân viên xác nhận, gửi hóa đơn PayPal). Ghi chú đơn có `[Đặt qua API cho trợ lý AI]`. Chặn như form: 5 đơn/giờ mỗi IP, trang web khác không gửi được từ trình duyệt.
- Trình duyệt AI cũng có thể mở `/routes/<chiều>/?date=YYYY-MM-DD&trip=<mã chuyến>&seats=N` để mở sẵn hộp đặt chỗ.

## Thông tin trang (`src/data/site.json`)

Tên trang, hotline, Zalo, email, giờ làm việc, Facebook, thông tin doanh nghiệp (`company`: tên, mã số thuế, địa chỉ, giấy phép), hình thức thanh toán (`paymentMethods`). Ô nào để trống thì không hiện trên trang. Sửa xong đẩy lên `main` là trang tự build lại.

Các file JSON khác trong `src/data/` (tuyến, chuyến, nhà xe...) chỉ là **dữ liệu dự phòng** khi không đọc được D1, và dùng để sinh dữ liệu mẫu. Dữ liệu thật nhập ở `/admin/`.

## Cấu trúc trang

Tiếng Anh là ngôn ngữ mặc định, nằm ở địa chỉ gốc. Ngôn ngữ khác nằm dưới `/<mã>/`, tiếng Việt dùng địa chỉ tiếng Việt dưới `/vi/`. Địa chỉ cũ (`/en/...` và trang tiếng Việt không có `/vi/`) được chuyển hẳn (301) sang địa chỉ mới.

- `/` trang chủ: banner, 2 chiều xe, lý do chọn, 3 bước đặt vé, điểm đến, hỏi đáp (tiếng Việt: `/vi/`)
- `/routes/hue-phong-nha/`, `/routes/phong-nha-hue/`: các chuyến, lọc theo nhà xe, loại xe, sắp xếp (tiếng Việt: `/vi/tuyen/hue-phong-nha/`...)
- `/booking-guide/`, `/payment/`, `/faq/`, `/about/`, `/contact/`, `/my-booking/`
- `/policy/terms/`, `/policy/cancellation/`, `/policy/privacy/`
- `/sitemap.xml`, `/robots.txt`

Code chính:

- `src/shared/render.js`: HTML thẻ chuyến xe, dùng chung cho bản build và Worker
- `worker/index.js`: điều hướng; `worker/live.js`: điền dữ liệu D1 vào trang; `worker/admin.js`, `worker/auth.js`: trang quản trị
- `src/layouts/Base.astro`: header, menu, footer; `src/styles/global.css`: giao diện

## Cơ sở dữ liệu D1 và kho ảnh R2

- `migrations/0001_tao_bang.sql`: bảng tuyến, chuyến, nhà xe, loại xe, đơn đặt chỗ
- `migrations/0002`, `0003`: dữ liệu mẫu ban đầu
- `migrations/0004_cai_dat_tin_nhan.sql`: cài đặt (dòng thông báo), tin nhắn liên hệ, nhật ký đăng nhập sai
- Migration chỉ chạy một lần mỗi file. Muốn đổi bảng thì thêm file mới, đừng sửa file cũ.
- `/media/<key>` trả ảnh từ R2, `/api/health` báo số tuyến và số chuyến đang bán.

## Đưa lên Cloudflare (GitHub Actions)

`.github/workflows/deploy.yml` chạy mỗi lần đẩy code lên `main`: build, tạo D1 `huephongnhabus-db` và R2 `huephongnhabus-media` nếu chưa có, chạy migration, deploy Worker `huephongnhabus`, rồi đặt mật khẩu quản trị nếu có.

Secret trong repo (Settings → Secrets and variables → Actions):

- `CLOUDFLARE_API_TOKEN`: quyền Account → Workers Scripts: Edit, D1: Edit, Workers R2 Storage: Edit
- `CLOUDFLARE_ACCOUNT_ID`: mã tài khoản Cloudflare
- `ADMIN_PASSWORD`: mật khẩu trang quản trị

Tắt Workers Builds (kết nối Git trong Worker trên Cloudflare) để không có hai nơi cùng deploy.
