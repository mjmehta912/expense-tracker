import type { Book, Txn } from './types';
import { fundsOf, unitsFor } from './ledger';
import { addDays, today } from './format';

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
export interface Price { nav: number; date: string; prev?: number }
/** "22-12-2026" and "96.23680" -> a price, or null when the reply makes no sense. */
export function readNav(d: { date?: string; nav?: string } | undefined): Price | null {
  const m = /^(\d\d)-(\d\d)-(\d{4})$/.exec(d?.date ?? ''), nav = Number(d?.nav);
  return m && nav > 0 && Number.isFinite(nav) ? { nav, date: `${m[3]}-${m[2]}-${m[1]}` } : null;
}
export async function latestNav(code: number): Promise<Price> {
  const read = (d: { data?: unknown }) => (Array.isArray(d?.data) ? d.data : []).flatMap((x: Parameters<typeof readNav>[0]) => readNav(x) ?? []).sort((a: Price, b: Price) => b.date.localeCompare(a.date)) as Price[];
  // Two weeks, so the price before the latest one is there too. A fund without recent prices still has a last one.
  let l = read(await get(`${code}?startDate=${addDays(today(), -14)}&endDate=${today()}`)); if (!l.length) l = read(await get(`${code}/latest`));
  if (!l.length) throw new Error('NO PRICE');
  return { ...l[0], prev: l.find(p => p.date < l[0].date)?.nav };
}
/** Saves newer prices into the book, so both people see them, also offline. */
export async function refreshPrices(book: Book, put: (path: string[], v: unknown) => void, force = false) {
  const all = Object.values(book.accounts).filter(a => !a.closed).flatMap(a => fundsOf(a).map(f => ({ a, f }))).filter(x => force || x.f.px.date < today() || !x.f.px.prev);
  if (!all.length || (!force && Date.now() - Number(localStorage.getItem('pricesAt') ?? 0) < 3 * 36e5)) return { failed: 0 };
  const newer = (match: (f: (typeof all)[number]['f']) => boolean, p: Price) => { for (const { a, f } of all) if (match(f) && (p.date > f.px.date || (p.date === f.px.date && (p.nav !== f.px.nav || (p.prev && p.prev !== f.px.prev))))) put(['accounts', a.id, 'funds', f.id, 'px'], p); };
  const codes = [...new Set(all.flatMap(x => x.f.code ?? []))], shares = new Set(all.flatMap(x => x.f.isin ?? []));
  const got = await Promise.allSettled([
    ...codes.map(async c => { const p = await latestNav(c); newer(f => f.code === c, p); }),
    ...(shares.size ? [shareList(true).then(l => { for (const s of l) if (shares.has(s.isin)) newer(f => f.isin === s.isin, s.px); })] : []),
  ]);
  const failed = got.filter(g => g.status === 'rejected').length;
  if (!failed) localStorage.setItem('pricesAt', String(Date.now()));
  return { failed };
}

/** Closing prices of every NSE and BSE share, put out each evening by .github/workflows/prices.yml. The whole list is read, so it never shows what you own. */
const SHARES = 'https://raw.githubusercontent.com/mjmehta912/expense-tracker/prices/prices.json';
export interface Share { isin: string; symbol: string; name: string; px: Price }
let shares: Promise<Share[]> | undefined;
export function readShares(d: { date?: string; rows?: unknown }): Share[] {
  const day = /^\d{4}-\d\d-\d\d$/;
  if (!day.test(d?.date ?? '') || !Array.isArray(d.rows)) throw new Error('PRICE LIST');
  return d.rows.filter(r => Array.isArray(r) && typeof r[0] === 'string' && r[3] > 0).map(r => ({ isin: r[0], symbol: String(r[1]), name: String(r[2]), px: { nav: r[3], date: [r[4], r[5]].find(x => typeof x === 'string' && day.test(x)) ?? d.date!, prev: typeof r[4] === 'number' && r[4] > 0 ? r[4] : undefined } }));
}
export function shareList(fresh = false) {
  if (!shares || fresh) {
    const p = shares = fetch(SHARES, { signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer' }).then(r => { if (!r.ok) throw new Error('PRICE LIST'); return r.json(); }).then(readShares);
    p.catch(() => { if (shares === p) shares = undefined; });
  }
  return shares;
}
/** Every word must appear. The exact symbol comes first, then symbols that start with it, then names. */
export function findShares(all: Share[], q: string) {
  const s = q.trim().toUpperCase(), words = s.split(/\s+/), rank = (x: Share) => (x.symbol === s ? 0 : x.symbol.startsWith(s) ? 1 : x.name.startsWith(s) ? 2 : 3);
  return all.filter(x => words.every(w => x.symbol.includes(w) || x.name.includes(w))).sort((a, b) => rank(a) - rank(b) || a.symbol.localeCompare(b.symbol));
}

/** The NAV that applies to money sent on a day: that day's, or the next one published. History comes newest first. */
export function navFor(day: string, history: Price[]) { return history.filter(p => p.date >= day).sort((a, b) => a.date.localeCompare(b.date))[0]; }
const tried = new Set<string>();
/** Sets guessed units right once the NAV for the entry's day is out. Units you typed are never touched. */
export async function settleUnits(now: () => { book: Book | null; txns: Txn[]; saveTxn: (t: Txn, old?: Txn) => void }) {
  const fundOf = (t: Txn) => (t.lot?.est ? now().book?.accounts[t.lot.acc]?.funds?.[t.lot.fund] : undefined);
  await Promise.all(now().txns.map(async t => {
    const f = fundOf(t); if (!f?.code || !(f.px?.date >= t.date)) return;
    const key = [t.id, t.date, f.code, f.px.date].join(); if (tried.has(key)) return; tried.add(key);
    try {
      const d = await get(`${f.code}?startDate=${t.date}&endDate=${addDays(t.date, 12)}`);
      const px = navFor(t.date, (Array.isArray(d?.data) ? d.data : []).flatMap((x: Parameters<typeof readNav>[0]) => readNav(x) ?? []));
      // The entry may have been changed, here or on the other phone, while the price was on its way.
      const live = now().txns.find(x => x.id === t.id);
      if (!px || !live?.lot?.est || live.date !== t.date || live.lot.fund !== t.lot!.fund) return;
      now().saveTxn({ ...live, lot: { acc: live.lot.acc, fund: live.lot.fund, units: unitsFor(live.amount, px.nav, live.to === live.lot.acc), px } }, live);
    } catch { tried.delete(key); }
  }));
}
