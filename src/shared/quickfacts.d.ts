export interface QA { q: string; a: string }
export function longDate(iso: string, lang: string): string;
export function routeStats(trips: any[], route: any): any;
export function quickFaq(o: { trips: any[]; route: any; fromName: string; toName: string; date: string | null; lang: string }): QA[];
export function quickFaqHtml(items: QA[]): string;
export function faqJsonLd(items: QA[], lang: string): object;
export function siteJsonLd(o: { lang: string; name: string; homeUrl: string; contacts?: any; routes?: any[]; areas?: string[] }): object[];
