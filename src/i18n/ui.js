// Chữ ngắn dùng trong thẻ chuyến xe và mô tả trang tuyến (Worker và Astro cùng dùng).
import { langInfo } from './langs.js';

const D = (h, m, hu, mu, sep = ' ') => (m ? `${h}${hu}${sep}${m}${mu}` : `${h}${hu}`);

export const UI = {
  vi: { book: 'Đặt chỗ', nextDay: '+1 ngày', all: 'Tất cả', noMatch: 'Không có chuyến khớp bộ lọc.', noTrips: 'Tuyến này đang cập nhật lịch chạy. Bạn gọi hotline để được tư vấn.', contact: 'liên hệ',
    dur: (h, m) => D(h, m, ' giờ', ' phút'),
    desc: (f, t, p, n, o, km, d) => `Vé xe ${f} đi ${t}${p ? ` từ ${p}` : ''}. ${n} chuyến mỗi ngày của ${o} nhà xe, quãng đường ${km} km, đi khoảng ${d}.` },
  en: { book: 'Book', nextDay: '+1 day', all: 'All', noMatch: 'No trips match your filters.', noTrips: 'The timetable for this route is being updated. Please call our hotline.', contact: 'on request',
    dur: (h, m) => D(h, m, 'h', 'm'),
    desc: (f, t, p, n, o, km, d) => `${f} to ${t} sleeper bus tickets${p ? ` from ${p}` : ''}. ${n} departures a day by ${o} bus companies, ${km} km, about ${d}. Book by WhatsApp, Telegram or Zalo.` },
  fr: { book: 'Réserver', nextDay: '+1 jour', all: 'Tous', noMatch: 'Aucun trajet ne correspond à vos filtres.', noTrips: 'Les horaires de cette ligne sont en cours de mise à jour. Appelez notre hotline.', contact: 'sur demande',
    dur: (h, m) => D(h, m, ' h', ' min'),
    desc: (f, t, p, n, o, km, d) => `Billets de bus ${f} – ${t}${p ? ` à partir de ${p}` : ''}. ${n} départs par jour avec ${o} compagnies, ${km} km, environ ${d}.` },
  de: { book: 'Buchen', nextDay: '+1 Tag', all: 'Alle', noMatch: 'Keine Fahrten entsprechen Ihren Filtern.', noTrips: 'Der Fahrplan für diese Strecke wird gerade aktualisiert. Bitte rufen Sie unsere Hotline an.', contact: 'auf Anfrage',
    dur: (h, m) => D(h, m, ' Std.', ' Min.'),
    desc: (f, t, p, n, o, km, d) => `Bustickets ${f} – ${t}${p ? ` ab ${p}` : ''}. ${n} Abfahrten täglich von ${o} Busunternehmen, ${km} km, etwa ${String(d).replace(/\.$/, "")}.` },
  es: { book: 'Reservar', nextDay: '+1 día', all: 'Todos', noMatch: 'Ningún viaje coincide con los filtros.', noTrips: 'Estamos actualizando los horarios de esta ruta. Llame a nuestra línea de atención.', contact: 'consultar',
    dur: (h, m) => D(h, m, ' h', ' min'),
    desc: (f, t, p, n, o, km, d) => `Billetes de autobús de ${f} a ${t}${p ? ` desde ${p}` : ''}. ${n} salidas diarias de ${o} empresas, ${km} km, unas ${d}.` },
  pt: { book: 'Reservar', nextDay: '+1 dia', all: 'Todos', noMatch: 'Nenhuma viagem corresponde aos filtros.', noTrips: 'Os horários desta rota estão sendo atualizados. Ligue para a nossa central.', contact: 'sob consulta',
    dur: (h, m) => D(h, m, ' h', ' min'),
    desc: (f, t, p, n, o, km, d) => `Passagens de ônibus de ${f} para ${t}${p ? ` a partir de ${p}` : ''}. ${n} partidas por dia de ${o} empresas, ${km} km, cerca de ${d}.` },
  zh: { book: '预订', nextDay: '+1天', all: '全部', noMatch: '没有符合筛选条件的班次。', noTrips: '本线路班次正在更新，请致电热线咨询。', contact: '请咨询',
    dur: (h, m) => D(h, m, '小时', '分钟', ''),
    desc: (f, t, p, n, o, km, d) => `${f}至${t}巴士票${p ? `，${p}起` : ''}。每天${n}班，${o}家巴士公司，全程${km}公里，约${d}。` },
  ja: { book: '予約', nextDay: '翌日着', all: 'すべて', noMatch: '条件に合う便はありません。', noTrips: 'この路線の時刻表は更新中です。ホットラインにお問い合わせください。', contact: 'お問い合わせ',
    dur: (h, m) => D(h, m, '時間', '分', ''),
    desc: (f, t, p, n, o, km, d) => `${f}発${t}行きバスチケット${p ? `（${p}から）` : ''}。1日${n}便、バス会社${o}社、距離${km}km、所要約${d}。` },
  ko: { book: '예약', nextDay: '+1일', all: '전체', noMatch: '조건에 맞는 버스가 없습니다.', noTrips: '이 노선의 시간표를 업데이트하고 있습니다. 핫라인으로 문의해 주세요.', contact: '문의',
    dur: (h, m) => D(h, m, '시간', '분'),
    desc: (f, t, p, n, o, km, d) => `${f}에서 ${t}까지 버스 티켓${p ? ` ${p}부터` : ''}. 하루 ${n}편, 버스 회사 ${o}곳, ${km}km, 약 ${d} 소요.` },
  th: { book: 'จอง', nextDay: '+1 วัน', all: 'ทั้งหมด', noMatch: 'ไม่มีเที่ยวรถที่ตรงกับตัวกรอง', noTrips: 'กำลังอัปเดตตารางเดินรถของเส้นทางนี้ กรุณาโทรสายด่วน', contact: 'สอบถาม',
    dur: (h, m) => D(h, m, ' ชม.', ' นาที'),
    desc: (f, t, p, n, o, km, d) => `ตั๋วรถโดยสาร ${f} ไป ${t}${p ? ` เริ่มต้น ${p}` : ''} วันละ ${n} เที่ยว จาก ${o} บริษัท ระยะทาง ${km} กม. ใช้เวลาประมาณ ${d}` },
  ru: { book: 'Забронировать', nextDay: '+1 день', all: 'Все', noMatch: 'Нет рейсов по выбранным фильтрам.', noTrips: 'Расписание этого маршрута обновляется. Позвоните на горячую линию.', contact: 'по запросу',
    dur: (h, m) => D(h, m, ' ч', ' мин'),
    desc: (f, t, p, n, o, km, d) => `Билеты на автобус ${f} – ${t}${p ? ` от ${p}` : ''}. ${n} рейсов в день, ${o} перевозчиков, ${km} км, около ${d}.` },
};

// Tên điểm đi, điểm đến theo ngôn ngữ (không có thì dùng tên tiếng Việt từ D1)
export const CITY_NAMES = {
  hue: { en: 'Hue', fr: 'Hué', de: 'Hue', es: 'Hue', pt: 'Hue', zh: '顺化', ja: 'フエ', ko: '후에', th: 'เว้', ru: 'Хюэ' },
  'phong-nha': { zh: '峰牙', ja: 'フォンニャ', ko: '퐁냐', th: 'ฟองญา', ru: 'Фонгня', en: 'Phong Nha' },
  'da-nang': { en: 'Da Nang', fr: 'Da Nang', de: 'Da Nang', es: 'Da Nang', pt: 'Da Nang', zh: '岘港', ja: 'ダナン', ko: '다낭', th: 'ดานัง', ru: 'Дананг' },
  'hoi-an': { en: 'Hoi An', fr: 'Hoi An', de: 'Hoi An', es: 'Hoi An', pt: 'Hoi An', zh: '会安', ja: 'ホイアン', ko: '호이안', th: 'ฮอยอัน', ru: 'Хойан' },
  'ninh-binh': { en: 'Ninh Binh', fr: 'Ninh Binh', de: 'Ninh Binh', es: 'Ninh Binh', pt: 'Ninh Binh', zh: '宁平', ja: 'ニンビン', ko: '닌빈', th: 'นิญบิ่ญ', ru: 'Ниньбинь' },
};
export const cityName = (id, viName, lang) => CITY_NAMES[id]?.[lang] || viName;

// Đón (chiều đi từ Huế) và trả (chiều về Huế) tận nơi trong thành phố Huế: mọi nhà xe đều có
export const HUE_DOOR = {
  vi: [
    "Đón tận nơi trong TP Huế",
    "Trả tận nơi trong TP Huế"
  ],
  en: [
    "Hotel pickup in Hue city",
    "Hotel drop-off in Hue city"
  ],
  fr: [
    "Prise en charge à l’hôtel à Hué",
    "Dépose à l’hôtel à Hué"
  ],
  de: [
    "Abholung am Hotel in Hue",
    "Absetzen am Hotel in Hue"
  ],
  es: [
    "Recogida en su hotel en Hue",
    "Le dejamos en su hotel en Hue"
  ],
  pt: [
    "Busca no seu hotel em Hue",
    "Desembarque no seu hotel em Hue"
  ],
  zh: [
    "顺化市区上门接客",
    "顺化市区送到酒店"
  ],
  ja: [
    "フエ市内のホテルでお迎え",
    "フエ市内のホテルまでお送り"
  ],
  ko: [
    "후에 시내 호텔 픽업",
    "후에 시내 호텔 하차"
  ],
  th: [
    "รับถึงที่พักในตัวเมืองเว้",
    "ส่งถึงที่พักในตัวเมืองเว้"
  ],
  ru: [
    "Встреча у отеля в Хюэ",
    "Высадка у отеля в Хюэ"
  ]
};
for (const [l, [pick, drop]] of Object.entries(HUE_DOOR)) Object.assign(UI[l], { hotelPick: pick, hotelDrop: drop });

// Dòng dưới giá trên thẻ chuyến: không cộng phí PayPal vào giá
export const NO_FEE = { vi: 'Không cộng phí PayPal', en: 'No PayPal fee', fr: 'Sans frais PayPal', de: 'Keine PayPal-Gebühr', es: 'Sin comisión de PayPal', pt: 'Sem taxa do PayPal', zh: '不加收PayPal手续费', ja: 'PayPal手数料なし', ko: 'PayPal 수수료 없음', th: 'ไม่บวกค่าธรรมเนียม PayPal', ru: 'Без комиссии PayPal' };
for (const [l, x] of Object.entries(NO_FEE)) UI[l].noFee = x;
// Chọn ngày đi trên trang chủ và trang chiều xe, số chỗ còn, ghi chú ngày ước tính
export const DATE_UI = {
  vi: { dateLabel: 'Ngày đi', searchGo: 'Tìm chuyến', prevDay: 'Ngày trước', nextDayBtn: 'Ngày sau', seatsLeft: (n) => `Còn ${n} chỗ`,
    estNote: 'Giờ chạy và giá của ngày này theo lịch mới nhất của nhà xe. Chúng tôi báo lại còn chỗ hay không khi bạn đặt.',
    noMoreToday: 'Hôm nay không còn chuyến nào. Bạn chọn ngày khác nhé.' },
  en: { dateLabel: 'Travel date', searchGo: 'Find buses', prevDay: 'Previous day', nextDayBtn: 'Next day', seatsLeft: (n) => `${n} seat${n === 1 ? '' : 's'} left`,
    estNote: 'Times and fares for this date follow the latest schedule. We confirm seats when you book.',
    noMoreToday: 'No more departures today. Please choose another date.' },
  fr: { dateLabel: 'Date du voyage', searchGo: 'Voir les bus', prevDay: 'Jour précédent', nextDayBtn: 'Jour suivant', seatsLeft: (n) => (n > 1 ? `${n} places restantes` : `${n} place restante`),
    estNote: 'Les horaires et tarifs de cette date suivent le dernier planning. Nous confirmons les places lors de la réservation.',
    noMoreToday: 'Plus de départs aujourd’hui. Choisissez une autre date.' },
  de: { dateLabel: 'Reisedatum', searchGo: 'Busse finden', prevDay: 'Vorheriger Tag', nextDayBtn: 'Nächster Tag', seatsLeft: (n) => `Noch ${n} ${n === 1 ? 'Platz' : 'Plätze'}`,
    estNote: 'Zeiten und Preise für dieses Datum folgen dem neuesten Fahrplan. Die Plätze bestätigen wir bei der Buchung.',
    noMoreToday: 'Heute keine Abfahrten mehr. Bitte wählen Sie ein anderes Datum.' },
  es: { dateLabel: 'Fecha del viaje', searchGo: 'Buscar autobuses', prevDay: 'Día anterior', nextDayBtn: 'Día siguiente', seatsLeft: (n) => (n === 1 ? 'Queda 1 plaza' : `Quedan ${n} plazas`),
    estNote: 'Los horarios y precios de esta fecha siguen el último calendario. Confirmamos las plazas al reservar.',
    noMoreToday: 'No hay más salidas hoy. Elija otra fecha.' },
  pt: { dateLabel: 'Data da viagem', searchGo: 'Buscar ônibus', prevDay: 'Dia anterior', nextDayBtn: 'Próximo dia', seatsLeft: (n) => (n === 1 ? 'Resta 1 lugar' : `Restam ${n} lugares`),
    estNote: 'Os horários e preços desta data seguem a programação mais recente. Confirmamos os lugares na reserva.',
    noMoreToday: 'Não há mais partidas hoje. Escolha outra data.' },
  zh: { dateLabel: '出发日期', searchGo: '查找班次', prevDay: '前一天', nextDayBtn: '后一天', seatsLeft: (n) => `剩${n}个座位`,
    estNote: '该日期的时刻和票价按最新班次表显示，预订时我们会确认座位。',
    noMoreToday: '今天已无班次，请选择其他日期。' },
  ja: { dateLabel: '乗車日', searchGo: '便を探す', prevDay: '前日', nextDayBtn: '翌日', seatsLeft: (n) => `残り${n}席`,
    estNote: 'この日の時刻と運賃は最新の時刻表に基づいています。座席はご予約時に確認します。',
    noMoreToday: '本日の便は終了しました。別の日を選んでください。' },
  ko: { dateLabel: '탑승일', searchGo: '버스 찾기', prevDay: '이전 날', nextDayBtn: '다음 날', seatsLeft: (n) => `${n}석 남음`,
    estNote: '이 날짜의 시간과 요금은 최신 시간표 기준입니다. 좌석은 예약 시 확인해 드립니다.',
    noMoreToday: '오늘은 남은 버스가 없습니다. 다른 날짜를 선택해 주세요.' },
  th: { dateLabel: 'วันเดินทาง', searchGo: 'ค้นหารถ', prevDay: 'วันก่อนหน้า', nextDayBtn: 'วันถัดไป', seatsLeft: (n) => `เหลือ ${n} ที่`,
    estNote: 'เวลาและราคาของวันที่เลือกอิงตามตารางล่าสุด เราจะยืนยันที่นั่งเมื่อคุณจอง',
    noMoreToday: 'วันนี้ไม่มีเที่ยวรถแล้ว กรุณาเลือกวันอื่น' },
  ru: { dateLabel: 'Дата поездки', searchGo: 'Найти автобусы', prevDay: 'Предыдущий день', nextDayBtn: 'Следующий день', seatsLeft: (n) => `Осталось мест: ${n}`,
    estNote: 'Время и цены на эту дату указаны по последнему расписанию. Наличие мест подтвердим при бронировании.',
    noMoreToday: 'Сегодня рейсов больше нет. Выберите другую дату.' },
};
for (const [l, x] of Object.entries(DATE_UI)) Object.assign(UI[l], x);
// Chuyến chạy quá gần (không đủ giờ làm việc để hỏi chỗ nhà xe, xem src/shared/booking-window.js): thẻ chuyến mời nhắn tin thay cho nút Đặt chỗ
export const SOON_UI = {
  vi: { soon: 'Sắp chạy, nhắn để giữ chỗ', soonBtn: 'Nhắn đặt chỗ' },
  en: { soon: 'Leaving soon: message us to book', soonBtn: 'Message us' },
  fr: { soon: 'Départ proche : écrivez-nous', soonBtn: 'Nous écrire' },
  de: { soon: 'Fährt bald: bitte schreiben Sie uns', soonBtn: 'Schreiben' },
  es: { soon: 'Sale pronto: escríbanos', soonBtn: 'Escribir' },
  pt: { soon: 'Parte em breve: fale conosco', soonBtn: 'Falar conosco' },
  zh: { soon: '即将发车，请留言预订', soonBtn: '留言预订' },
  ja: { soon: 'まもなく出発：メッセージでご予約を', soonBtn: 'メッセージ' },
  ko: { soon: '곧 출발: 메시지로 예약해 주세요', soonBtn: '메시지 보내기' },
  th: { soon: 'ใกล้ออกแล้ว ทักแชทเพื่อจอง', soonBtn: 'ทักแชท' },
  ru: { soon: 'Скоро отправление: напишите нам', soonBtn: 'Написать' },
};
for (const [l, x] of Object.entries(SOON_UI)) Object.assign(UI[l], x);
// Ô tìm chuyến trang chủ: chọn điểm đi, điểm đến (mọi tuyến từ Hội An tới Ninh Bình)
const SEARCH_UI = {
  vi: { fromLabel: 'Điểm đi', toLabel: 'Điểm đến', noRoute: 'Chưa có xe giữa hai điểm này. Nhắn tin cho chúng tôi để được tư vấn.' },
  en: { fromLabel: 'From', toLabel: 'To', noRoute: 'We have no buses between these two places yet. Message us and we will help.' },
  fr: { fromLabel: 'Départ', toLabel: 'Arrivée', noRoute: 'Pas encore de bus entre ces deux lieux. Écrivez-nous, nous vous aiderons.' },
  de: { fromLabel: 'Von', toLabel: 'Nach', noRoute: 'Zwischen diesen Orten haben wir noch keine Busse. Schreiben Sie uns, wir helfen gern.' },
  es: { fromLabel: 'Origen', toLabel: 'Destino', noRoute: 'Aún no tenemos autobuses entre estos dos lugares. Escríbenos y te ayudamos.' },
  pt: { fromLabel: 'Origem', toLabel: 'Destino', noRoute: 'Ainda não temos ônibus entre esses dois lugares. Fale conosco e ajudamos.' },
  zh: { fromLabel: '出发地', toLabel: '目的地', noRoute: '这两地之间暂无巴士，请给我们留言。' },
  ja: { fromLabel: '出発地', toLabel: '目的地', noRoute: 'この2地点間のバスはまだありません。メッセージでご相談ください。' },
  ko: { fromLabel: '출발지', toLabel: '도착지', noRoute: '두 곳 사이의 버스는 아직 없습니다. 메시지로 문의해 주세요.' },
  th: { fromLabel: 'ต้นทาง', toLabel: 'ปลายทาง', noRoute: 'ยังไม่มีรถระหว่างสองที่นี้ ทักแชทหาเราได้เลย' },
  ru: { fromLabel: 'Откуда', toLabel: 'Куда', noRoute: 'Между этими пунктами автобусов пока нет. Напишите нам, мы поможем.' },
};
for (const [l, x] of Object.entries(SEARCH_UI)) Object.assign(UI[l], x);
// Phía Huế của một tuyến: 'pick' khi đi từ Huế, 'drop' khi về Huế
// Chỉ tuyến Huế ⇄ Phong Nha: nhà xe tuyến này đều đón trả tận nơi trong TP Huế; tuyến khác chưa chắc nên không ghi.
export const hueSide = (fromCity, toCity) => (fromCity === 'hue' && toCity === 'phong-nha' ? 'pick' : toCity === 'hue' && fromCity === 'phong-nha' ? 'drop' : null);

export const ui = (lang) => UI[lang] || UI.vi;

// Giá gốc lưu bằng tiền đồng; trang khách hiện đô la Mỹ = tiền đồng ÷ tỷ giá, luôn làm tròn LÊN đô chẵn.
export const USD_RATE = 24000;
export const toUsd = (vnd, rate) => (vnd ? Math.ceil(vnd / (rate > 0 ? rate : USD_RATE)) : vnd);
const usdFmt = (lang, digits) => new Intl.NumberFormat(langInfo(lang).locale, {
  style: 'currency', currency: 'USD', currencyDisplay: lang === 'vi' ? 'code' : 'symbol', minimumFractionDigits: digits, maximumFractionDigits: digits,
});
// n: số đô la chẵn (đã quy đổi)
export const formatPrice = (n, lang = 'vi') => usdFmt(lang, 0).format(n);
// cents: số tiền hóa đơn tính bằng cent
export const formatUsd = (cents, lang = 'en') => usdFmt(lang, cents % 100 ? 2 : 0).format(cents / 100);
export const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';

export const formatDuration = (m, lang = 'vi') => {
  if (!m && m !== 0) return '';
  return ui(lang).dur(Math.floor(m / 60), m % 60);
};

// Tên loại xe theo ngôn ngữ: names là JSON {"en": "...", ...} lưu trong D1
export function localName(name, names, lang) {
  if (lang === 'vi' || !names) return name;
  try {
    const o = typeof names === 'string' ? JSON.parse(names) : names;
    return o[lang] || o.en || name;
  } catch { return name; }
}
