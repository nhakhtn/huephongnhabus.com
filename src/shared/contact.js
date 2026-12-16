// Thông tin liên hệ dùng chung cho Astro (lúc build) và Worker (lúc khách mở trang).
// Quản trị lưu các giá trị này trong D1 (settings, khóa "contact"); thiếu khóa nào thì dùng src/data/site.json.
// Trong HTML, phần tử liên hệ mang:
//   data-ch="<khóa>"  : Worker đặt lại href
//   data-ct="<khóa>"  : Worker đặt lại chữ hiển thị
//   data-cs="<khóa>"  : Worker ẩn đi khi giá trị trống

export const CONTACT_KEYS = ['hotline', 'whatsapp', 'telegram', 'zalo', 'email', 'hours', 'facebook', 'company_name', 'tax_code', 'address', 'license'];

export function contactDefaults(site) {
  const c = site.company || {};
  return {
    hotline: site.hotline || '', whatsapp: site.whatsapp || '', telegram: site.telegram || '', zalo: site.zalo || '',
    email: site.email || '', hours: site.workingHours || '', facebook: site.facebook || '',
    company_name: c.legalName || '', tax_code: c.taxCode || '', address: c.address || '', license: c.license || '',
  };
}

// Giá trị dùng thật: WhatsApp, Telegram và Zalo để trống thì dùng số hotline
export function effective(raw) {
  const c = { ...raw };
  if (!c.whatsapp) c.whatsapp = c.hotline;
  if (!c.telegram) c.telegram = c.hotline;
  if (!c.zalo) c.zalo = c.hotline;
  return c;
}

// Số điện thoại dạng quốc tế, chỉ chữ số (0912 345 678 -> 84912345678)
export function intlDigits(v) {
  const s = String(v || '').trim();
  const d = s.replace(/\D/g, '');
  if (s.startsWith('+')) return d;
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0')) return '84' + d.slice(1);
  return d;
}

export const telegramUser = (v) => String(v || '').trim().replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '').replace(/^@/, '');

export function contactHref(key, v) {
  if (!v) return '';
  switch (key) {
    case 'hotline': return 'tel:+' + intlDigits(v);
    case 'whatsapp': return 'https://wa.me/' + intlDigits(v);
    case 'zalo': return 'https://zalo.me/' + String(v).replace(/\D/g, '');
    case 'telegram': {
      const u = telegramUser(v);
      return /^\+?[\d\s.-]{6,}$/.test(u) ? 'https://t.me/+' + intlDigits(u) : 'https://t.me/' + encodeURIComponent(u);
    }
    case 'email': return 'mailto:' + String(v).trim();
    case 'facebook': {
      const s = String(v).trim();
      return /^https:\/\//i.test(s) ? s : 'https://www.facebook.com/' + encodeURIComponent(s.replace(/^@/, ''));
    }
    default: return '';
  }
}

// Chữ hiển thị cho kênh Telegram
export const contactText = (key, v) => (key === 'telegram' && v && !/^\+?[\d\s.-]{6,}$/.test(telegramUser(v)) ? '@' + telegramUser(v) : String(v || ''));
