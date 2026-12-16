# huephongnhabus.com

Trang bán vé xe khách nhiều nhà xe, làm bằng [Astro](https://astro.build). Mọi trang được dựng sẵn thành HTML (tốt cho SEO) và chạy trên Cloudflare Pages.

> Bản hiện tại dùng **dữ liệu mẫu**. Nút "Đặt chỗ" mới chỉ hiện hướng dẫn gọi hotline.

## Chạy trên máy

```bash
npm install
npm run dev      # mở http://localhost:4321
npm run build    # dựng trang ra thư mục dist/
```

Cần Node 22.23.4 trở lên.

## Dữ liệu (thư mục `src/data/`)

| File | Nội dung |
|---|---|
| `site.json` | Tên trang, hotline, Zalo, email, dòng thông báo dữ liệu mẫu, các tuyến nổi bật ở trang chủ |
| `cities.json` | Điểm đi, điểm đến (`id` dùng trong địa chỉ trang, ví dụ `hue`, `phong-nha`) |
| `operators.json` | Nhà xe |
| `bus-types.json` | Loại xe |
| `routes.json` | Tuyến. `id` = `<điểm đi>-<điểm đến>`, thành địa chỉ `/tuyen/<id>/` |
| `trips.json` | Chuyến: `routeId`, `operatorId`, `busType`, giờ đi, giờ đến, giá, số chỗ còn, điểm đón/trả |

Thêm tuyến: thêm một dòng vào `routes.json` và các chuyến của nó vào `trips.json` (dùng `id` có sẵn trong `cities.json`, `operators.json`, `bus-types.json`). Đẩy lên GitHub là Cloudflare tự dựng lại trang.

Muốn tắt dòng "dữ liệu mẫu" thì để `sampleDataNotice` thành chuỗi rỗng và bỏ khối `.notice` trong `src/layouts/Base.astro`.

Code đọc dữ liệu nằm ở `src/lib/data.ts`. Khi có nguồn dữ liệu thật, chỉ cần đổi file này.

## Cấu trúc trang

- `/` trang chủ: ô tìm tuyến, tuyến nổi bật, tất cả tuyến
- `/tuyen/` danh sách tuyến
- `/tuyen/<id>/` một tuyến: các chuyến, lọc theo nhà xe, loại xe, sắp xếp theo giờ hoặc giá
- `/sitemap.xml`, `/robots.txt`

## Cơ sở dữ liệu D1 và kho ảnh R2

- `migrations/0001_tao_bang.sql`: các bảng `cities`, `operators`, `bus_types`, `routes`, `trips`, `bookings`. Cột `*_key` giữ đường dẫn ảnh trong R2.
- `migrations/0002_du_lieu_mau.sql`, `0003_chi_hue_phong_nha.sql`: dữ liệu mẫu, sinh từ JSON bằng `node scripts/make-seed.mjs migrations/<file mới>.sql`. File mới nạp lại tuyến, chuyến từ JSON và giữ nguyên đơn đặt chỗ.
- Migration chỉ chạy một lần mỗi file. Muốn đổi bảng thì thêm file mới (`0003_...sql`), đừng sửa file cũ.
- Trang công khai hiện vẫn đọc từ JSON. D1 sẽ dùng khi có đặt chỗ và trang quản trị.
- `worker/index.js`: `/media/<key>` trả ảnh từ R2, `/api/health` báo số tuyến, số chuyến trong D1.

Chạy thử cả Worker trên máy: `npm run db:migrate:local` rồi `npm run dev:worker`.

## Đưa lên Cloudflare (GitHub Actions)

File `.github/workflows/deploy.yml` chạy mỗi lần đẩy code lên `main`: build, tạo D1 `huephongnhabus-db` và R2 `huephongnhabus-media` nếu chưa có, chạy migration, rồi deploy Worker `huephongnhabus`.

Cần 2 secret trong repo (Settings → Secrets and variables → Actions → New repository secret):

- `CLOUDFLARE_API_TOKEN`: token có quyền Account → Workers Scripts: Edit, D1: Edit, Workers R2 Storage: Edit
- `CLOUDFLARE_ACCOUNT_ID`: mã tài khoản Cloudflare

Tắt Workers Builds (kết nối Git trong Worker trên Cloudflare) để không có hai nơi cùng deploy.
