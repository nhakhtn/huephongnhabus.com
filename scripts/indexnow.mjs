// Báo IndexNow (Bing, Yandex, Seznam, Naver...) những trang mới hoặc đã đổi sau mỗi lần deploy.
// Chạy trong GitHub Action sau bước "Deploy Worker"; chạy tay: node scripts/indexnow.mjs
//
// Cách làm: đọc dist/sitemap.xml, băm (sha256) file HTML đã build của từng địa chỉ, so với bản băm
// của lần deploy trước (.indexnow/manifest.json, Action giữ qua cache). Chỉ gửi địa chỉ mới, đã đổi
// hoặc đã bỏ khỏi sitemap. Chưa có bản băm cũ (lần đầu, hoặc cache hết hạn) thì gửi tất cả.
// Gửi được hết mới lưu bản băm mới, nên lần sau gửi lại nếu lần này lỗi.
// Lỗi gì cũng chỉ in cảnh báo, không bao giờ làm hỏng deploy (luôn thoát mã 0).
//
// Biến môi trường:
//   INDEXNOW_KEY       khoá (bắt buộc); file public/<khoá>.txt chứa đúng khoá đó
//   INDEXNOW_DIST      thư mục build (mặc định dist)
//   INDEXNOW_MANIFEST  file bản băm (mặc định .indexnow/manifest.json)
//   INDEXNOW_ENDPOINT  mặc định https://api.indexnow.org/indexnow
//   INDEXNOW_DRY_RUN=1 chỉ in danh sách, không gửi, không lưu bản băm
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const DIST = process.env.INDEXNOW_DIST || 'dist';
const MANIFEST = process.env.INDEXNOW_MANIFEST || '.indexnow/manifest.json';
const ENDPOINT = process.env.INDEXNOW_ENDPOINT || 'https://api.indexnow.org/indexnow';
const KEY = (process.env.INDEXNOW_KEY || '').trim();
const DRY = process.env.INDEXNOW_DRY_RUN === '1';
const BATCH = 10000; // IndexNow nhận tối đa 10.000 địa chỉ mỗi lần gửi

const warn = (m) => console.log(`::warning::IndexNow: ${m}`);

// Bỏ phần đổi theo năm (dòng © năm ở chân trang) để sang năm mới không tính là mọi trang đều đổi
const normalize = (html) => html.replace(/©\s*\d{4}/g, '©');

export function locsOf(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
}

export function fileOf(dist, url) {
  let p = decodeURIComponent(new URL(url).pathname);
  if (p.endsWith('/')) p += 'index.html';
  return join(dist, p);
}

export function hashPages(dist, urls) {
  const out = {};
  for (const u of urls) {
    const f = fileOf(dist, u);
    out[u] = existsSync(f) ? createHash('sha256').update(normalize(readFileSync(f, 'utf8'))).digest('hex') : 'missing';
  }
  return out;
}

export function changedUrls(oldMap, newMap) {
  if (!oldMap) return Object.keys(newMap);
  const changed = Object.keys(newMap).filter((u) => oldMap[u] !== newMap[u]);
  const removed = Object.keys(oldMap).filter((u) => !(u in newMap));
  return [...changed, ...removed];
}

async function submit(host, urls) {
  for (let i = 0; i < urls.length; i += BATCH) {
    const urlList = urls.slice(i, i + BATCH);
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key: KEY, keyLocation: `https://${host}/${KEY}.txt`, urlList }),
      signal: AbortSignal.timeout(30000),
    });
    const text = (await res.text().catch(() => '')).slice(0, 300);
    // 200: đã nhận; 202: đã nhận, đang kiểm tra khoá (bình thường ở lần gửi đầu)
    if (res.status !== 200 && res.status !== 202) throw new Error(`HTTP ${res.status} ${text}`);
    console.log(`IndexNow: đã gửi ${urlList.length} địa chỉ (HTTP ${res.status}).`);
  }
}

async function main() {
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(KEY)) return warn('thiếu INDEXNOW_KEY hoặc khoá không hợp lệ, bỏ qua.');
  const keyFile = join(DIST, `${KEY}.txt`);
  if (!existsSync(keyFile) || readFileSync(keyFile, 'utf8').trim() !== KEY) return warn(`không thấy ${keyFile} chứa đúng khoá, bỏ qua.`);
  const sitemap = join(DIST, 'sitemap.xml');
  if (!existsSync(sitemap)) return warn(`không thấy ${sitemap}, bỏ qua.`);

  const urls = locsOf(readFileSync(sitemap, 'utf8'));
  if (!urls.length) return warn('sitemap không có địa chỉ nào, bỏ qua.');
  const host = new URL(urls[0]).host;
  const mine = urls.filter((u) => new URL(u).host === host);

  const newMap = hashPages(DIST, mine);
  let oldMap = null;
  try { if (existsSync(MANIFEST)) oldMap = JSON.parse(readFileSync(MANIFEST, 'utf8')); } catch { oldMap = null; }
  const list = changedUrls(oldMap, newMap);

  console.log(`IndexNow: sitemap có ${mine.length} địa chỉ; ${oldMap ? 'so với lần deploy trước' : 'chưa có bản băm cũ, gửi tất cả'}: ${list.length} địa chỉ cần báo.`);
  if (DRY) { list.slice(0, 50).forEach((u) => console.log('  ' + u)); if (list.length > 50) console.log(`  ... và ${list.length - 50} địa chỉ khác`); return; }

  if (list.length) await submit(host, list);
  mkdirSync(dirname(MANIFEST), { recursive: true });
  writeFileSync(MANIFEST, JSON.stringify(newMap));
}

main().catch((e) => warn(`gửi không được (${e.message}). Lần deploy sau sẽ gửi lại.`)).finally(() => process.exit(0));
