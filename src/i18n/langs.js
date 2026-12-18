// Danh sách ngôn ngữ và bản đồ địa chỉ trang theo ngôn ngữ.
// Dùng chung cho Astro (lúc build) và Worker (chọn ngôn ngữ theo trình duyệt).
// Thêm ngôn ngữ: thêm 1 dòng vào LANGS, 1 khối vào src/i18n/ui.js và 1 file src/i18n/content/<mã>.json.

export const LANGS = [
  { code: 'vi', name: 'Tiếng Việt', locale: 'vi-VN', og: 'vi_VN', flag: '🇻🇳' },
  { code: 'en', name: 'English', locale: 'en-US', og: 'en_US', flag: '🇬🇧' },
  { code: 'fr', name: 'Français', locale: 'fr-FR', og: 'fr_FR', flag: '🇫🇷' },
  { code: 'de', name: 'Deutsch', locale: 'de-DE', og: 'de_DE', flag: '🇩🇪' },
  { code: 'es', name: 'Español', locale: 'es-ES', og: 'es_ES', flag: '🇪🇸' },
  { code: 'pt', name: 'Português', locale: 'pt-BR', og: 'pt_BR', flag: '🇵🇹' },
  { code: 'zh', name: '简体中文', locale: 'zh-CN', og: 'zh_CN', flag: '🇨🇳', html: 'zh-Hans' },
  { code: 'ja', name: '日本語', locale: 'ja-JP', og: 'ja_JP', flag: '🇯🇵' },
  { code: 'ko', name: '한국어', locale: 'ko-KR', og: 'ko_KR', flag: '🇰🇷' },
  { code: 'th', name: 'ไทย', locale: 'th-TH', og: 'th_TH', flag: '🇹🇭' },
  { code: 'ru', name: 'Русский', locale: 'ru-RU', og: 'ru_RU', flag: '🇷🇺' },
];
// Ngôn ngữ mặc định của trang: tiếng Anh nằm ở gốc (/, /routes/...), vì khách phần lớn là người nước ngoài.
// Các ngôn ngữ khác nằm dưới /<mã>/; tiếng Việt dùng địa chỉ tiếng Việt (/vi/tuyen/...).
export const DEFAULT_LANG = 'en';
export const CODES = LANGS.map((l) => l.code);
export const langInfo = (code) => LANGS.find((l) => l.code === code) || LANGS[0];

export const PAGES = {
  home: { vi: '', x: '' },
  routes: { vi: 'tuyen', x: 'routes' },
  guide: { vi: 'huong-dan-dat-ve', x: 'booking-guide' },
  payment: { vi: 'thanh-toan', x: 'payment' },
  faq: { vi: 'cau-hoi-thuong-gap', x: 'faq' },
  about: { vi: 'gioi-thieu', x: 'about' },
  contact: { vi: 'lien-he', x: 'contact' },
  terms: { vi: 'chinh-sach/dieu-khoan', x: 'policy/terms' },
  cancel: { vi: 'chinh-sach/doi-huy-ve', x: 'policy/cancellation' },
  privacy: { vi: 'chinh-sach/bao-mat', x: 'policy/privacy' },
  lookup: { vi: 'tra-cuu-ve', x: 'my-booking' },
  guides: { vi: 'guides', x: 'guides' },
};

// Bài hướng dẫn (src/i18n/guides/<mã>.json): địa chỉ giống nhau ở mọi ngôn ngữ, giữ đúng địa chỉ cũ của trang.
// Hầu hết nằm dưới /guides/<bài>/; riêng Huế và Phong Nha nằm ở gốc (/hue/, /phong-nha/).
export const GUIDES = ['sleeper-bus', 'limousine-vs-sleeper-bus', 'bus-travel-tips', 'hue', 'phong-nha',
  'hue-to-phong-nha', 'phong-nha-to-hue', 'phong-nha-day-trip-from-hue', 'phong-nha-2-days',
  'paradise-cave', 'phong-nha-cave-boat-trip', 'dark-cave', 'son-doong-cave', 'best-time-to-visit',
  'hue-imperial-city', 'hue-royal-tombs', 'dmz-between-hue-and-phong-nha',
  'hue-phong-nha-distance', 'hue-to-phong-nha-by-train', 'hue-to-phong-nha-by-motorbike', 'dong-hoi-to-phong-nha',
  'where-to-stay-in-phong-nha', 'things-to-do-in-phong-nha', 'mooc-spring-and-botanic-garden'];
// Bài đã gỡ (không thuộc tuyến Huế – Phong Nha): chuyển hẳn (301) sang bài gần nhất, '' = trang mục lục Cẩm nang.
const REMOVED_GUIDES = { hanoi: 'phong-nha', 'ninh-binh': 'phong-nha', 'da-nang-hoi-an': 'hue', 'hai-van-pass': 'hue',
  'nha-trang-da-lat': '', 'vietnam-by-bus-north-to-south': '' };
const ROOT_GUIDES = ['hue', 'phong-nha'];

// Trang theo loại xe (cả hai chiều Huế ⇄ Phong Nha). Thêm loại xe: thêm 1 dòng ở đây và nội dung ở src/i18n/vehicles/.
export const VEHICLES = {
  sleeper: { vi: 'xe-giuong-nam-hue-phong-nha', x: 'hue-phong-nha-sleeper-bus' },
  limousine: { vi: 'xe-limousine-hue-phong-nha', x: 'hue-phong-nha-limousine' },
};
const guidePath = (id) => (ROOT_GUIDES.includes(id) ? id : `guides/${id}`);

const fieldOf = (lang) => (lang === 'vi' ? 'vi' : 'x');

function matchSlug(slug, field) {
  const r = slug.match(new RegExp(`^${PAGES.routes[field]}/([a-z0-9-]+)$`));
  if (r) return { key: 'route', routeId: r[1] };
  const g = GUIDES.find((id) => guidePath(id) === slug);
  if (g) return { key: 'post', routeId: g };
  const v = Object.keys(VEHICLES).find((id) => VEHICLES[id][field] === slug);
  if (v) return { key: 'vehicle', routeId: v };
  for (const [key, p] of Object.entries(PAGES)) if (p[field] === slug) return { key, routeId: '' };
  return null;
}

// key: tên trang trong PAGES, hoặc 'route' kèm routeId, 'post' (bài hướng dẫn) kèm mã bài, 'vehicle' kèm mã loại xe
export function pageUrl(key, lang = DEFAULT_LANG, routeId = '') {
  const f = fieldOf(lang);
  const slug = key === 'route' ? `${PAGES.routes[f]}/${routeId}` : key === 'post' ? guidePath(routeId) : key === 'vehicle' ? VEHICLES[routeId][f] : PAGES[key][f];
  const prefix = lang === DEFAULT_LANG ? '' : `/${lang}`;
  return slug ? `${prefix}/${slug}/` : `${prefix}/`;
}

// Đọc địa chỉ ra { lang, key, routeId }; không khớp trang nào thì trả null
export function parsePath(pathname) {
  let lang = DEFAULT_LANG, rest = pathname;
  const m = pathname.match(/^\/([a-z]{2})(\/.*)?$/);
  if (m && m[1] !== DEFAULT_LANG && CODES.includes(m[1])) { lang = m[1]; rest = m[2] || '/'; }
  const hit = matchSlug(rest.replace(/^\/+|\/+$/g, ''), fieldOf(lang));
  return hit ? { lang, ...hit } : null;
}

// Địa chỉ cũ (trước khi tiếng Anh thành mặc định): /en/... và trang tiếng Việt không có /vi/.
// Trả địa chỉ mới để chuyển hẳn (301), không phải địa chỉ cũ thì trả null.
export function legacyUrl(pathname) {
  const r = pathname.match(/^(?:\/([a-z]{2}))?\/guides\/([a-z0-9-]+)\/?$/);
  if (r && r[2] in REMOVED_GUIDES) {
    const lang = r[1] && CODES.includes(r[1]) ? r[1] : DEFAULT_LANG;
    const to = REMOVED_GUIDES[r[2]];
    return to ? pageUrl('post', lang, to) : pageUrl('guides', lang);
  }
  const m = pathname.match(/^\/en(\/.*)?$/);
  if (m) {
    const hit = matchSlug((m[1] || '/').replace(/^\/+|\/+$/g, ''), 'x');
    return hit ? pageUrl(hit.key, 'en', hit.routeId) : null;
  }
  if (/^\/[a-z]{2}(\/|$)/.test(pathname) && CODES.includes(pathname.slice(1, 3))) return null;
  const slug = pathname.replace(/^\/+|\/+$/g, '');
  if (!slug || matchSlug(slug, 'x')) return null; // đã là trang tiếng Anh (vd. /guides/..., /hue/)
  const hit = matchSlug(slug, 'vi');
  return hit ? pageUrl(hit.key, 'vi', hit.routeId) : null;
}

// Chọn ngôn ngữ hợp nhất từ header Accept-Language của trình duyệt
export function pickLang(header) {
  if (!header) return null;
  const prefs = header.split(',').map((part) => {
    const [tag, ...params] = part.trim().split(';');
    const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
    return { tag: tag.toLowerCase(), q: q ? Number(q.slice(2)) || 0 : 1 };
  }).filter((p) => p.tag && p.q > 0).sort((a, b) => b.q - a.q);
  for (const p of prefs) {
    const base = p.tag.split('-')[0];
    if (CODES.includes(base)) return base;
  }
  // Trang dành cho khách nước ngoài: trình duyệt dùng ngôn ngữ chưa hỗ trợ thì cho xem tiếng Anh
  return prefs.length ? 'en' : null;
}
