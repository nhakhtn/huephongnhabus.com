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

## Đưa lên Cloudflare (Workers)

File `wrangler.jsonc` báo Cloudflare phục vụ thư mục `dist`. Trong Worker → Settings → Build:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Tên Worker phải trùng `name` trong `wrangler.jsonc` (đang là `huephongnhabus`)
- Biến môi trường (nếu build báo Node cũ): `NODE_VERSION` = `22.23.5`
