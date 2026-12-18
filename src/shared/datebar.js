// Ô chọn ngày đi ở trình duyệt khách: ngày theo giờ Việt Nam, nút ngày trước / ngày sau, gọi /api/trips khi đổi ngày.
export const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
export const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const MAX_DAYS = 180;

/**
 * root: phần tử chứa [data-datebar]. onChange(date) trả Promise; trong lúc chờ, ô ngày bị khoá.
 * Trả { get(): ngày đang chọn }.
 */
export function initDateBar(root, onChange) {
  const bar = root.querySelector('[data-datebar]');
  if (!bar) return { get: vnToday };
  const input = bar.querySelector('input[type=date]');
  const steps = [...bar.querySelectorAll('[data-step]')];
  const day = bar.querySelector('.date-day');
  const today = vnToday();
  const max = addDays(today, MAX_DAYS);
  input.min = today;
  input.max = max;
  const fromUrl = new URLSearchParams(location.search).get('date') || '';
  if (!input.value || input.value < today || input.value > max) input.value = /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) && fromUrl >= today && fromUrl <= max ? fromUrl : today;
  let current = input.value;
  const locale = document.documentElement.lang || 'en';
  const show = () => {
    try {
      day.textContent = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${current}T00:00:00Z`));
    } catch { day.textContent = ''; }
    steps.forEach((b) => (b.disabled = Number(b.dataset.step) < 0 ? current <= today : current >= max));
  };
  const go = async (date) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { input.value = current; return; }
    if (date < today) date = today;
    if (date > max) date = max;
    input.value = date;
    if (date === current) return show();
    current = date;
    show();
    const url = new URL(location.href);
    if (date === today) url.searchParams.delete('date'); else url.searchParams.set('date', date);
    history.replaceState(history.state, '', url);
    bar.classList.add('loading');
    try { await onChange(date); } finally { bar.classList.remove('loading'); }
  };
  input.addEventListener('change', () => go(input.value));
  steps.forEach((b) => b.addEventListener('click', () => go(addDays(current, Number(b.dataset.step)))));
  show();
  return { get: () => current, initial: current, today };
}

/** Gọi /api/trips. Trả JSON hoặc null nếu lỗi. */
export async function fetchTrips({ date, lang, routes, limit = 0 }) {
  const q = new URLSearchParams({ date, lang, routes: routes.join(','), limit: String(limit) });
  try {
    const res = await fetch(`/api/trips?${q}`, { headers: { accept: 'application/json' } });
    const data = await res.json();
    return res.ok && data.ok ? data : null;
  } catch { return null; }
}

/** Ghi chú ngày ước tính dưới ô chọn ngày. */
export function setNote(root, show) {
  const note = root.querySelector('.date-note');
  if (!note) return;
  if (note.dataset.text) note.textContent = note.dataset.text;
  note.hidden = !show;
}
