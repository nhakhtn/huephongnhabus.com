import site from '../data/site.json';
export { site };
export const telHref = (n: string) => `tel:${n.replace(/[^\d+]/g, '')}`;
export const zaloHref = (n: string) => `https://zalo.me/${n.replace(/\D/g, '')}`;
// Mục menu chính. Hai chiều xe đứng đầu, bấm vào là thấy chuyến luôn.
export const mainNav = [
  { href: '/tuyen/hue-phong-nha/', label: 'Huế → Phong Nha', dir: true },
  { href: '/tuyen/phong-nha-hue/', label: 'Phong Nha → Huế', dir: true },
  { href: '/huong-dan-dat-ve/', label: 'Hướng dẫn đặt vé' },
  { href: '/gioi-thieu/', label: 'Giới thiệu' },
  { href: '/lien-he/', label: 'Liên hệ' },
];
