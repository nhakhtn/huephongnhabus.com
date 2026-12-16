import { defineConfig } from 'astro/config';
import site from './src/data/site.json' with { type: 'json' };

// Trang tĩnh: mọi trang được dựng sẵn thành HTML khi build, công cụ tìm kiếm đọc được ngay.
export default defineConfig({
  site: site.url,
  output: 'static',
  trailingSlash: 'always',
});
