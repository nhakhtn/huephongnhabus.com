// Đọc nội dung theo ngôn ngữ và thay các chỗ {…} trong câu.
import { LANGS, pageUrl } from './langs.js';
import { esc } from '../shared/render.js';
import { contactDefaults, effective, contactHref, contactText } from '../shared/contact.js';
import site from '../data/site.json';

const files = import.meta.glob('./content/*.json', { eager: true, import: 'default' }) as Record<string, any>;
const CONTENT: Record<string, any> = {};
for (const l of LANGS) CONTENT[l.code] = files[`./content/${l.code}.json`];

export const t = (lang: string) => CONTENT[lang] || CONTENT.vi;

// Bài hướng dẫn: src/i18n/guides/<mã>.json; ngôn ngữ chưa dịch thì dùng bản tiếng Anh
const guideFiles = import.meta.glob('./guides/*.json', { eager: true, import: 'default' }) as Record<string, any>;
export const guides = (lang: string) => guideFiles[`./guides/${lang}.json`] || guideFiles['./guides/en.json'];
export const contacts = effective(contactDefaults(site));
export const siteName = (lang: string) => (lang === 'vi' ? site.nameVi : site.name);
export const domain = new URL(site.url).host;

// Liên kết liên hệ: Worker đổi href và chữ theo giá trị quản trị đã cài
export const chLink = (key: string, label?: string, cls = '') =>
  `<a data-ch="${key}" href="${esc(contactHref(key, contacts[key]))}"${cls ? ` class="${cls}"` : ''}${key === 'hotline' || key === 'email' ? '' : ' rel="noopener" target="_blank"'}>${label ?? `<span data-ct="${key}">${esc(contactText(key, contacts[key]))}</span>`}</a>`;

export function fill(str: string, lang: string, vars: Record<string, string | number> = {}): string {
  return String(str ?? '').replace(/\{([a-z]+)(?::([a-z0-9-]+))?\}/g, (m, k, arg) => {
    switch (k) {
      case 'site': return siteName(lang);
      case 'domain': return domain;
      case 'hotline': return chLink('hotline');
      case 'phone': return `<span data-ct="hotline">${esc(contacts.hotline)}</span>`;
      case 'whatsapp': return chLink('whatsapp', 'WhatsApp');
      case 'zalo': return chLink('zalo', 'Zalo');
      case 'telegram': return chLink('telegram', 'Telegram');
      case 'url': return pageUrl(arg, lang);
      case 'route': return pageUrl('route', lang, arg);
      case 'guide': return pageUrl('post', lang, arg);
      case 'vehicle': return pageUrl('vehicle', lang, arg);
      default: return k in vars ? String(vars[k]) : m;
    }
  });
}

// Bản chỉ chữ (cho thẻ title, meta): bỏ thẻ HTML
export const fillText = (str: string, lang: string, vars: Record<string, string | number> = {}) =>
  fill(str, lang, vars).replace(/<[^>]+>/g, '');
