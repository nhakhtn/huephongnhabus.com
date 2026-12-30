// Câu hỏi nhanh có số liệu thật (mất bao lâu, giá bao nhiêu) cho trang chủ, trang Hỏi đáp và trang chiều xe.
// Số liệu lấy từ danh sách chuyến của ngày đang xem (Worker: Vexere hoặc lịch chạy trong D1; bản build: dữ liệu dự phòng).
// Không có chuyến thì chỉ nói quãng đường và thời gian tuyến, không bịa giá.
// Dùng chung cho Astro (lúc build) và Worker (lúc khách mở trang). AI (ChatGPT, Gemini, Claude...) hay trích nguyên câu trả lời ngắn kiểu này.
import { esc, formatPrice, formatDuration } from './render.js';
import { langInfo } from '../i18n/langs.js';

// pr: khoảng giá; sched: câu về số chuyến trong ngày (rỗng nếu không có chuyến)
const T = {
  vi: {
    qDur: (f, t) => `Xe từ ${f} đi ${t} mất bao lâu?`,
    aDur: (x) => `Khoảng ${x.dur}${x.range ? ` (từ ${x.a} đến ${x.b} tùy chuyến)` : ''}, quãng đường khoảng ${x.km} km.`,
    sched: (x) => ` Ngày ${x.date} có ${x.n} chuyến, sớm nhất ${x.first}, muộn nhất ${x.last}.`,
    qPrice: (f, t) => `Vé xe ${f} đi ${t} giá bao nhiêu?`,
    pr: (a, b) => (a === b ? a : `từ ${a} đến ${b}`),
    aPrice: (x) => `Ngày ${x.date}: ${x.pr} một người, ${x.n} chuyến của ${x.ops} nhà xe. Giá trên trang là giá phải trả, không cộng phí PayPal.`,
    none: (x) => `Ngày ${x.date} chưa có giá vé trên trang. Bạn gọi hoặc nhắn tin để hỏi giá.`,
  },
  en: {
    qDur: (f, t) => `How long is the bus from ${f} to ${t}?`,
    aDur: (x) => `About ${x.dur}${x.range ? ` (${x.a} to ${x.b} depending on the bus)` : ''} for roughly ${x.km} km.`,
    sched: (x) => ` On ${x.date} there ${x.n === 1 ? 'is 1 departure' : `are ${x.n} departures`}, the first at ${x.first} and the last at ${x.last}.`,
    qPrice: (f, t) => `How much is the bus from ${f} to ${t}?`,
    pr: (a, b) => (a === b ? a : `${a} to ${b}`),
    aPrice: (x) => `On ${x.date}: ${x.pr} per person, across ${x.n} departure${x.n === 1 ? '' : 's'} by ${x.ops} bus compan${x.ops === 1 ? 'y' : 'ies'}. The price shown is what you pay, with no PayPal fee added.`,
    none: (x) => `No fares are listed for ${x.date} yet. Call or message us for a price.`,
  },
  fr: {
    qDur: (f, t) => `Combien de temps dure le trajet en bus de ${f} à ${t} ?`,
    aDur: (x) => `Environ ${x.dur}${x.range ? ` (de ${x.a} à ${x.b} selon le bus)` : ''} pour environ ${x.km} km.`,
    sched: (x) => ` Le ${x.date}, il y a ${x.n} départ${x.n > 1 ? 's' : ''}, le premier à ${x.first} et le dernier à ${x.last}.`,
    qPrice: (f, t) => `Combien coûte le bus de ${f} à ${t} ?`,
    pr: (a, b) => (a === b ? a : `de ${a} à ${b}`),
    aPrice: (x) => `Le ${x.date} : ${x.pr} par personne, sur ${x.n} départ${x.n > 1 ? 's' : ''} de ${x.ops} compagnie${x.ops > 1 ? 's' : ''}. Le prix affiché est le prix payé, sans frais PayPal.`,
    none: (x) => `Pas encore de tarif pour le ${x.date}. Appelez-nous ou écrivez-nous pour connaître le prix.`,
  },
  de: {
    qDur: (f, t) => `Wie lange dauert die Busfahrt von ${f} nach ${t}?`,
    aDur: (x) => `Etwa ${x.dur}${x.range ? ` (${x.a} bis ${x.b}, je nach Bus)` : ''} für rund ${x.km} km.`,
    sched: (x) => ` Am ${x.date} gibt es ${x.n} Abfahrt${x.n === 1 ? '' : 'en'}, die erste um ${x.first}, die letzte um ${x.last}.`,
    qPrice: (f, t) => `Was kostet der Bus von ${f} nach ${t}?`,
    pr: (a, b) => (a === b ? a : `${a} bis ${b}`),
    aPrice: (x) => `Am ${x.date}: ${x.pr} pro Person, bei ${x.n} Abfahrt${x.n === 1 ? '' : 'en'} von ${x.ops} Busunternehmen. Der angezeigte Preis ist der Endpreis, ohne PayPal-Gebühr.`,
    none: (x) => `Für den ${x.date} sind noch keine Preise eingetragen. Rufen Sie uns an oder schreiben Sie uns.`,
  },
  es: {
    qDur: (f, t) => `¿Cuánto tarda el autobús de ${f} a ${t}?`,
    aDur: (x) => `Alrededor de ${x.dur}${x.range ? ` (de ${x.a} a ${x.b} según el autobús)` : ''}, unos ${x.km} km.`,
    sched: (x) => ` El ${x.date} hay ${x.n} salida${x.n === 1 ? '' : 's'}, la primera a las ${x.first} y la última a las ${x.last}.`,
    qPrice: (f, t) => `¿Cuánto cuesta el autobús de ${f} a ${t}?`,
    pr: (a, b) => (a === b ? a : `de ${a} a ${b}`),
    aPrice: (x) => `El ${x.date}: ${x.pr} por persona, en ${x.n} salida${x.n === 1 ? '' : 's'} de ${x.ops} empresa${x.ops === 1 ? '' : 's'}. El precio que ves es el que pagas, sin comisión de PayPal.`,
    none: (x) => `Aún no hay precios para el ${x.date}. Llámanos o escríbenos para consultar.`,
  },
  pt: {
    qDur: (f, t) => `Quanto tempo leva o ônibus de ${f} para ${t}?`,
    aDur: (x) => `Cerca de ${x.dur}${x.range ? ` (de ${x.a} a ${x.b}, conforme o ônibus)` : ''}, uns ${x.km} km.`,
    sched: (x) => ` Em ${x.date} há ${x.n} partida${x.n === 1 ? '' : 's'}, a primeira às ${x.first} e a última às ${x.last}.`,
    qPrice: (f, t) => `Quanto custa o ônibus de ${f} para ${t}?`,
    pr: (a, b) => (a === b ? a : `de ${a} a ${b}`),
    aPrice: (x) => `Em ${x.date}: ${x.pr} por pessoa, em ${x.n} partida${x.n === 1 ? '' : 's'} de ${x.ops} empresa${x.ops === 1 ? '' : 's'}. O preço mostrado é o que você paga, sem taxa do PayPal.`,
    none: (x) => `Ainda não há preços para ${x.date}. Ligue ou mande mensagem para saber o preço.`,
  },
  zh: {
    qDur: (f, t) => `从${f}到${t}坐大巴要多久？`,
    aDur: (x) => `约${x.dur}${x.range ? `（视车次${x.a}至${x.b}）` : ''}，全程约${x.km}公里。`,
    sched: (x) => `${x.date}共有${x.n}班车，最早${x.first}，最晚${x.last}。`,
    qPrice: (f, t) => `从${f}到${t}的大巴票价多少？`,
    pr: (a, b) => (a === b ? a : `${a}至${b}`),
    aPrice: (x) => `${x.date}：每人${x.pr}，共${x.n}班车，${x.ops}家巴士公司。页面显示的价格即实付价格，不加收PayPal手续费。`,
    none: (x) => `${x.date}暂无票价，请致电或发消息询问。`,
  },
  ja: {
    qDur: (f, t) => `${f}から${t}までバスでどのくらいかかりますか？`,
    aDur: (x) => `約${x.dur}${x.range ? `（便により${x.a}〜${x.b}）` : ''}、距離は約${x.km}kmです。`,
    sched: (x) => `${x.date}は${x.n}便あり、始発は${x.first}、最終は${x.last}です。`,
    qPrice: (f, t) => `${f}から${t}までのバス料金はいくらですか？`,
    pr: (a, b) => (a === b ? a : `${a}〜${b}`),
    aPrice: (x) => `${x.date}：1人${x.pr}、バス会社${x.ops}社・${x.n}便です。表示価格がお支払い額で、PayPal手数料はかかりません。`,
    none: (x) => `${x.date}の料金はまだ掲載されていません。お電話かメッセージでお問い合わせください。`,
  },
  ko: {
    qDur: (f, t) => `${f}에서 ${t}까지 버스로 얼마나 걸리나요?`,
    aDur: (x) => `약 ${x.dur}${x.range ? `(버스에 따라 ${x.a}~${x.b})` : ''}, 거리는 약 ${x.km}km입니다.`,
    sched: (x) => ` ${x.date}에는 ${x.n}편이 있으며 첫차는 ${x.first}, 막차는 ${x.last}입니다.`,
    qPrice: (f, t) => `${f}에서 ${t}까지 버스 요금은 얼마인가요?`,
    pr: (a, b) => (a === b ? a : `${a}~${b}`),
    aPrice: (x) => `${x.date}: 1인 ${x.pr}, 버스 회사 ${x.ops}곳의 ${x.n}편입니다. 표시된 가격이 결제 금액이며 PayPal 수수료는 붙지 않습니다.`,
    none: (x) => `${x.date} 요금은 아직 없습니다. 전화나 메시지로 문의해 주세요.`,
  },
  th: {
    qDur: (f, t) => `รถบัสจาก${f}ไป${t}ใช้เวลานานเท่าไร`,
    aDur: (x) => `ประมาณ ${x.dur}${x.range ? ` (${x.a} ถึง ${x.b} แล้วแต่รถ)` : ''} ระยะทางราว ${x.km} กม.`,
    sched: (x) => ` วันที่ ${x.date} มี ${x.n} เที่ยว เที่ยวแรก ${x.first} เที่ยวสุดท้าย ${x.last}`,
    qPrice: (f, t) => `ค่ารถบัสจาก${f}ไป${t}เท่าไร`,
    pr: (a, b) => (a === b ? a : `${a} ถึง ${b}`),
    aPrice: (x) => `วันที่ ${x.date}: คนละ ${x.pr} จาก ${x.n} เที่ยวของ ${x.ops} บริษัทรถ ราคาที่แสดงคือราคาที่จ่ายจริง ไม่บวกค่าธรรมเนียม PayPal`,
    none: (x) => `ยังไม่มีราคาสำหรับวันที่ ${x.date} โทรหรือส่งข้อความสอบถามราคาได้`,
  },
  ru: {
    qDur: (f, t) => `Сколько ехать на автобусе из ${f} в ${t}?`,
    aDur: (x) => `Около ${x.dur}${x.range ? ` (от ${x.a} до ${x.b} в зависимости от автобуса)` : ''}, примерно ${x.km} км.`,
    sched: (x) => ` ${x.date}: рейсов — ${x.n}, первый в ${x.first}, последний в ${x.last}.`,
    qPrice: (f, t) => `Сколько стоит автобус из ${f} в ${t}?`,
    pr: (a, b) => (a === b ? a : `от ${a} до ${b}`),
    aPrice: (x) => `${x.date}: ${x.pr} с человека, рейсов — ${x.n}, перевозчиков — ${x.ops}. Цена на сайте — окончательная, без комиссии PayPal.`,
    none: (x) => `Цен на ${x.date} пока нет. Позвоните или напишите нам.`,
  },
};

const tpl = (lang) => T[lang] || T.en;

/** Ngày dạng chữ theo ngôn ngữ (18 tháng 12, 2026 / December 18, 2026...) */
export function longDate(iso, lang) {
  if (!iso) return '';
  return new Intl.DateTimeFormat(langInfo(lang).locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${iso}T00:00:00Z`));
}

/**
 * Số liệu một chiều trong một ngày.
 * trips: chuyến của ngày (cả chuyến đã chạy hôm nay); route: { distanceKm, durationMinutes } (thời gian dự phòng)
 */
export function routeStats(trips, route) {
  const list = trips || [];
  // Thời gian chạy: bỏ số vô lý từ dữ liệu nhà xe (210 km dưới 3 tiếng, hoặc trên 7 tiếng vì xe đi vòng tuyến khác)
  const durs = list.filter((t) => !t.arrivalApprox && t.durationMinutes >= 180 && t.durationMinutes <= 420).map((t) => t.durationMinutes).sort((a, b) => a - b);
  const prices = list.map((t) => t.price).filter((p) => p > 0);
  const vnd = list.map((t) => t.priceVnd).filter((p) => p > 0);
  const deps = list.map((t) => t.departure).filter(Boolean).sort();
  return {
    n: list.length,
    ops: new Set(list.map((t) => t.operatorId)).size,
    first: deps[0] || null,
    last: deps[deps.length - 1] || null,
    km: route?.distanceKm || null,
    durMedian: durs.length ? Math.round((durs[Math.floor((durs.length - 1) / 2)] + durs[Math.floor(durs.length / 2)]) / 10) * 5 : route?.durationMinutes || null,
    durMin: durs.length ? durs[0] : null,
    durMax: durs.length ? durs[durs.length - 1] : null,
    minUsd: prices.length ? Math.min(...prices) : null,
    maxUsd: prices.length ? Math.max(...prices) : null,
    minVnd: vnd.length ? Math.min(...vnd) : null,
    maxVnd: vnd.length ? Math.max(...vnd) : null,
  };
}

/** Câu hỏi nhanh [{q, a}] cho một chiều. date: YYYY-MM-DD (ngày của danh sách chuyến). */
export function quickFaq({ trips, route, fromName, toName, date, lang }) {
  const L = tpl(lang);
  const s = routeStats(trips, route);
  const out = [];
  const x = { date: longDate(date, lang), n: s.n, ops: s.ops, first: s.first, last: s.last, km: s.km };
  if (s.durMedian && s.km) {
    const range = s.durMin && s.durMax && s.durMax - s.durMin >= 30;
    const a = L.aDur({ ...x, dur: formatDuration(s.durMedian, lang), range, a: range ? formatDuration(s.durMin, lang) : '', b: range ? formatDuration(s.durMax, lang) : '' });
    out.push({ q: L.qDur(fromName, toName), a: a + (s.n && s.first ? L.sched(x) : '') });
  }
  if (date) {
    const a = s.minUsd ? L.aPrice({ ...x, pr: L.pr(formatPrice(s.minUsd, lang), formatPrice(s.maxUsd, lang)) }) : L.none(x);
    out.push({ q: L.qPrice(fromName, toName), a });
  }
  return out;
}

/** HTML các câu hỏi nhanh (giống mục Hỏi đáp: <details>) */
export const quickFaqHtml = (items) =>
  items.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('');

/** Dữ liệu có cấu trúc FAQPage */
export const faqJsonLd = (items, lang) => ({
  '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: lang,
  mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
});

// Số điện thoại mẫu (0900 000 000) thì không đưa vào dữ liệu có cấu trúc
const realPhone = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 8 && d.replace(/[^0]/g, '').length < 7 ? String(v).trim() : null; };

/**
 * Dữ liệu có cấu trúc cho trang chủ: WebSite + đơn vị bán vé (TravelAgency) kèm giá từng chiều.
 * routes: [{ name: 'Huế → Phong Nha', url, stats: routeStats(...) }]
 */
export function siteJsonLd({ lang, name, homeUrl, contacts = {}, routes = [], areas = [] }) {
  const phone = realPhone(contacts.hotline);
  const org = {
    '@context': 'https://schema.org', '@type': 'TravelAgency', '@id': homeUrl + '#org', name, url: homeUrl,
    ...(contacts.email ? { email: contacts.email } : {}),
    ...(phone ? { telephone: phone } : {}),
    ...(contacts.address ? { address: contacts.address } : {}),
    ...(contacts.facebook && /^https:\/\//i.test(contacts.facebook) ? { sameAs: [contacts.facebook] } : {}),
    ...(areas.length ? { areaServed: areas.map((a) => ({ '@type': 'Place', name: a })) } : {}),
    makesOffer: routes.map((r) => ({
      '@type': r.stats?.minUsd ? 'AggregateOffer' : 'Offer', name: r.name, url: r.url,
      itemOffered: { '@type': 'Service', serviceType: 'Bus ticket', name: r.name },
      ...(r.stats?.minUsd ? { priceCurrency: 'USD', lowPrice: r.stats.minUsd, highPrice: r.stats.maxUsd, offerCount: r.stats.n } : {}),
    })),
  };
  return [
    { '@context': 'https://schema.org', '@type': 'WebSite', name, url: homeUrl, inLanguage: lang, publisher: { '@id': homeUrl + '#org' } },
    org,
  ];
}
