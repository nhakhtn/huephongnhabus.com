// Đọc dữ liệu từ các file JSON trong src/data. Muốn đổi nguồn dữ liệu thật sau này, chỉ cần sửa file này.
import citiesJson from '../data/cities.json';
import operatorsJson from '../data/operators.json';
import busTypesJson from '../data/bus-types.json';
import routesJson from '../data/routes.json';
import tripsJson from '../data/trips.json';
import site from '../data/site.json';
import { toUsd } from '../i18n/ui.js';

export interface City { id: string; name: string; region: string }
export interface Operator { id: string; name: string; rating: number | null; phone: string; description: string }
export interface BusType { id: string; name: string; names?: Record<string, string> }
export interface Route { id: string; from: string; to: string; distanceKm: number; durationMinutes: number; description: string }
export interface Trip {
  id: string; routeId: string; operatorId: string; busType: string;
  departure: string; arrival: string; arrivesNextDay: boolean; durationMinutes: number;
  price: number; priceVnd?: number; seatsLeft: number; pickup: string; dropoff: string;
}

export const cities = citiesJson as City[];
export const operators = operatorsJson as Operator[];
export const busTypes = busTypesJson as BusType[];
export const routes = routesJson as Route[];
// Giá trang khách: đô la Mỹ (làm tròn lên); giữ giá gốc tiền đồng ở priceVnd
export const trips = (tripsJson as Trip[]).map((t) => ({ ...t, priceVnd: t.price, price: toUsd(t.price, site.usdRate) }));

const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
const cityMap = byId(cities);
const opMap = byId(operators);
const typeMap = byId(busTypes);

export const city = (id: string) => cityMap.get(id)!;
export const operator = (id: string) => opMap.get(id)!;
export const busType = (id: string) => typeMap.get(id)!;

export const tripsOf = (routeId: string) =>
  trips.filter((t) => t.routeId === routeId).sort((a, b) => a.departure.localeCompare(b.departure));

export const minPrice = (routeId: string) => Math.min(...tripsOf(routeId).map((t) => t.price));

export { formatPrice, formatDuration } from '../shared/render.js';
import { localName } from '../i18n/ui.js';
import { placeName } from '../shared/places.js';

// Thêm tên nhà xe, tên loại xe để dựng thẻ chuyến (giống dữ liệu Worker đọc từ D1)
export const tripView = (t: Trip, lang = 'vi') => ({
  ...t,
  operatorName: operator(t.operatorId).name,
  rating: operator(t.operatorId).rating,
  busTypeName: localName(busType(t.busType).name, busType(t.busType).names, lang),
  vehicleRaw: busType(t.busType).name,
  pickup: placeName(t.pickup, lang, t.operatorId, operator(t.operatorId).name),
  dropoff: placeName(t.dropoff, lang, t.operatorId, operator(t.operatorId).name),
});
