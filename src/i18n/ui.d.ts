export const UI: Record<string, any>;
export const CITY_NAMES: Record<string, Record<string, string>>;
export function cityName(id: string, viName: string, lang: string): string;
export function ui(lang: string): any;
export function formatPrice(n: number, lang?: string): string;
export function formatDuration(m: number, lang?: string): string;
export function localName(name: string, names: unknown, lang: string): string;
