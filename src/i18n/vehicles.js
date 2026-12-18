// Nội dung trang theo loại xe (src/i18n/vehicles/<mã>.json), dùng chung cho Astro và Worker.
import vi from './vehicles/vi.json';
import en from './vehicles/en.json';
import fr from './vehicles/fr.json';
import de from './vehicles/de.json';
import es from './vehicles/es.json';
import pt from './vehicles/pt.json';
import zh from './vehicles/zh.json';
import ja from './vehicles/ja.json';
import ko from './vehicles/ko.json';
import th from './vehicles/th.json';
import ru from './vehicles/ru.json';

export const VEHICLE_CONTENT = { vi, en, fr, de, es, pt, zh, ja, ko, th, ru };
export const vehicleText = (lang) => VEHICLE_CONTENT[lang] || VEHICLE_CONTENT.en;
