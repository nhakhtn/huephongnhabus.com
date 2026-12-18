export interface Lang { code: string; name: string; locale: string; og: string; flag: string; html?: string }
export const LANGS: Lang[];
export const DEFAULT_LANG: string;
export const CODES: string[];
export function langInfo(code: string): Lang;
export const PAGES: Record<string, { vi: string; x: string }>;
export const GUIDES: string[];
export function pageUrl(key: string, lang?: string, routeId?: string): string;
export function parsePath(pathname: string): { lang: string; key: string; routeId: string } | null;
export function pickLang(header: string | null): string | null;
export function legacyUrl(pathname: string): string | null;
export const VEHICLES: Record<string, { vi: string; x: string }>;
