export const CONTACT_KEYS: string[];
export function contactDefaults(site: any): Record<string, string>;
export function effective(raw: Record<string, string>): Record<string, string>;
export function intlDigits(v: string): string;
export function telegramUser(v: string): string;
export function contactHref(key: string, v: string): string;
export function contactText(key: string, v: string): string;
