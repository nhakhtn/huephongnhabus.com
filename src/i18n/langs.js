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
export const DEFAULT_LANG = 'vi';
export const CODES = LANGS.map((l) => l.code);
export const langInfo = (code) => LANGS.find((l) => l.code === code) || LANGS[0];

// Địa chỉ từng trang: tiếng Việt giữ địa chỉ cũ, các ngôn ngữ khác dùng địa chỉ tiếng Anh sau /<mã>/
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
};

const slugOf = (key, lang) => (lang === DEFAULT_LANG ? PAGES[key].vi : PAGES[key].x);

// key: tên trang trong PAGES, hoặc 'route' kèm routeId
export function pageUrl(key, lang = DEFAULT_LANG, routeId = '') {
  const slug = key === 'route' ? `${slugOf('routes', lang)}/${routeId}` : slugOf(key, lang);
  const prefix = lang === DEFAULT_LANG ? '' : `/${lang}`;
  return slug ? `${prefix}/${slug}/` : `${prefix}/`;
}

// Đọc địa chỉ ra { lang, key, routeId }; không khớp trang nào thì trả null
export function parsePath(pathname) {
  let lang = DEFAULT_LANG, rest = pathname;
  const m = pathname.match(/^\/([a-z]{2})(\/.*)?$/);
  if (m && m[1] !== DEFAULT_LANG && CODES.includes(m[1])) { lang = m[1]; rest = m[2] || '/'; }
  const slug = rest.replace(/^\/+|\/+$/g, '');
  const field = lang === DEFAULT_LANG ? 'vi' : 'x';
  const r = slug.match(new RegExp(`^${PAGES.routes[field]}/([a-z0-9-]+)$`));
  if (r) return { lang, key: 'route', routeId: r[1] };
  for (const [key, p] of Object.entries(PAGES)) if (p[field] === slug) return { lang, key, routeId: '' };
  return null;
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
