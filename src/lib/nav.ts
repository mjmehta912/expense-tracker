import type { Book } from './types';
import { fundsOf } from './ledger';
import { today } from './format';

/** Daily mutual fund prices from mfapi.in, which republishes the AMFI list. Only the fund code is sent. */
const API = 'https://api.mfapi.in/mf/';
async function get(path: string) {
  const r = await fetch(API + path, { signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error('PRICE SERVICE');
  return r.json();
}
export interface Scheme { code: number; name: string }
export async function searchFunds(q: string): Promise<Scheme[]> {
  const l = await get('search?q=' + encodeURIComponent(q));
  return (Array.isArray(l) ? l : []).filter(x => Number.isInteger(x?.schemeCode) && typeof x.schemeName === 'string').map(x => ({ code: x.schemeCode, name: x.schemeName }));
}
export interface Price { nav: number; date: string }
/** "22-12-2026" and "96.23680" -> a price, or null when the reply makes no sense. */
export function readNav(d: { date?: string; nav?: string } | undefined): Price | null {
  const m = /^(\d\d)-(\d\d)-(\d{4})$/.exec(d?.date ?? ''), nav = Number(d?.nav);
  return m && nav > 0 && Number.isFinite(nav) ? { nav, date: `${m[3]}-${m[2]}-${m[1]}` } : null;
}
export async function latestNav(code: number): Promise<Price> {
  const p = readNav((await get(`${code}/latest`))?.data?.[0]);
  if (!p) throw new Error('NO PRICE');
  return p;
}
/** Saves newer prices into the book, so both people see them, also offline. */
export async function refreshPrices(book: Book, put: (path: string[], v: unknown) => void, force = false) {
  const all = Object.values(book.accounts).filter(a => !a.closed).flatMap(a => fundsOf(a).map(f => ({ a, f }))).filter(x => force || x.f.px.date < today());
  if (!all.length || (!force && Date.now() - Number(localStorage.getItem('navAt') ?? 0) < 3 * 36e5)) return { failed: 0 };
  const codes = [...new Set(all.map(x => x.f.code))];
  const got = await Promise.allSettled(codes.map(latestNav));
  got.forEach((g, i) => { if (g.status === 'fulfilled') for (const { a, f } of all) if (f.code === codes[i] && (g.value.date > f.px.date || (g.value.date === f.px.date && g.value.nav !== f.px.nav))) put(['accounts', a.id, 'funds', f.id, 'px'], g.value); });
  const failed = got.filter(g => g.status === 'rejected').length;
  if (!failed) localStorage.setItem('navAt', String(Date.now()));
  return { failed };
}
