import type { Book, Txn } from './types';
import { fundsOf, unitsFor } from './ledger';
import { addDays, showDate, today } from './format';

/** Fund search, older NAVs, and a second source for new ones: mfapi.in, which republishes the AMFI list, at times days late. Only the fund code is sent. */
const API = 'https://api.mfapi.in/mf/';
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** The service refuses a burst of requests (429), so a refused or dropped one is asked again after a pause. */
async function get(path: string) {
  for (let n = 1; ; n++) {
    const r = await fetch(API + path, { signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer' }).catch(() => null);
    if (r?.ok) return r.json();
    // A refusal can also arrive as a plain network error.
    const busy = !r || r.status === 429;
    if (n >= (busy ? 4 : 3) || (!busy && r.status < 500) || (!r && !navigator.onLine)) throw new Error('PRICE SERVICE');
    await wait(700 * 2 ** (n - 1));
  }
}
let slot = 0;
/** Lets background requests start one after another, about 7 a second. */
const turn = () => { const now = Date.now(), at = slot = Math.max(now, slot + 150); return wait(at - now); };
export interface Scheme { code: number; name: string }
const SHORT: [RegExp, string][] = [[/\bicici pr(u|ud)?\b/, 'icici prudential'], [/\babsl\b/, 'aditya birla sun life'], [/\bppfas\b/, 'parag parikh'], [/\bfunds? of funds?\b/, 'fof']];
/** Statement and app names differ from the official one: short forms are written out, and words that say nothing are left out. */
export const plainName = (q: string) => SHORT.reduce((s, [a, b]) => s.replace(a, b), q.toLowerCase().replace(/[^a-z0-9&]+/g, ' ')).split(' ').filter(w => w && !/^(fund|plan|option|scheme|the)$/.test(w));
/** The service wants every word to match. When nothing does, the plain name is tried, then the name with any one word left out. */
export async function searchFunds(q: string): Promise<Scheme[]> {
  const exact = await search(q); if (exact.length) return exact;
  const words = plainName(q), plain = words.length ? await search(words.join(' ')) : []; if (plain.length || words.length < 3) return plain;
  // Never the words that tell two versions of one fund apart.
  const drop = words.slice(0, 10).filter(w => !/^(direct|regular|growth|idcw|dividend)$/.test(w));
  const found = await Promise.all(drop.map(w => search(words.filter(x => x !== w).join(' '))));
  return [...new Map(found.flat().map(s => [s.code, s])).values()];
}
async function search(q: string): Promise<Scheme[]> {
  const l = await get('search?q=' + encodeURIComponent(q));
  return (Array.isArray(l) ? l : []).filter(x => Number.isInteger(x?.schemeCode) && typeof x.schemeName === 'string').map(x => ({ code: x.schemeCode, name: x.schemeName }));
}
export interface Price { nav: number; date: string; prev?: number }
/** "22-12-2026" and "96.23680" -> a price, or null when the reply makes no sense. */
export function readNav(d: { date?: string; nav?: string } | undefined): Price | null {
  const m = /^(\d\d)-(\d\d)-(\d{4})$/.exec(d?.date ?? ''), nav = Number(d?.nav);
  return m && nav > 0 && Number.isFinite(nav) ? { nav, date: `${m[3]}-${m[2]}-${m[1]}` } : null;
}
async function serviceNav(code: number): Promise<Price> {
  const read = (d: { data?: unknown }) => (Array.isArray(d?.data) ? d.data : []).flatMap((x: Parameters<typeof readNav>[0]) => readNav(x) ?? []).sort((a: Price, b: Price) => b.date.localeCompare(a.date)) as Price[];
  // Two weeks, so the price before the latest one is there too. A fund without recent prices still has a last one.
  let l = read(await get(`${code}?startDate=${addDays(today(), -14)}&endDate=${today()}`)); if (!l.length) l = read(await get(`${code}/latest`));
  if (!l.length) throw new Error('NO PRICE');
  return { ...l[0], prev: l.find(p => p.date < l[0].date)?.nav };
}
/** The last few NAVs of every fund straight from AMFI, put out by .github/workflows/prices.yml. AMFI's own site cannot be read from a browser. */
const FUNDS = 'https://raw.githubusercontent.com/mjmehta912/expense-tracker/prices/funds.json';
export interface FundList { dates: string[]; navs: Record<string, number[]> }
let funds: Promise<FundList> | undefined;
export function fundList(fresh = false) {
  if (!funds || fresh) {
    const p = funds = fetch(FUNDS, { signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer' }).then(r => { if (!r.ok) throw new Error('FUND LIST'); return r.json(); })
      .then((d: FundList) => { if (!Array.isArray(d?.dates) || !d.dates.length || !d.navs) throw new Error('FUND LIST'); return d; });
    p.catch(() => { if (funds === p) funds = undefined; });
  }
  return funds;
}
/** One fund's prices in the list, newest first. */
const listed = (l: FundList | null, code: number): Price[] => (l?.navs[code] ?? []).flatMap((nav, i) => (nav > 0 && l!.dates[i] ? [{ nav, date: l!.dates[i] }] : []));
/** The last weekday before today, whose NAV should be out by now. */
const due = () => { let d = addDays(today(), -1); while ([0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) d = addDays(d, -1); return d; };
/** AMFI's price. The price service is asked too when that one is missing or old, and the newer of the two wins. */
export async function latestNav(code: number, list = fundList(), pause?: () => Promise<unknown>): Promise<Price> {
  const [p, before] = listed(await list.catch(() => null), code), own = p && { ...p, prev: before?.nav };
  if (own && own.date >= due()) return own;
  await pause?.();
  const other = await serviceNav(code).catch(e => { if (own) return own; throw e; });
  return own && own.date >= other.date ? own : other;
}
type Put = (path: string[], v: unknown) => void;
/** The day of the newest fund price and share price, to show how fresh they are. */
export interface Fresh { failed: string[]; funds?: string; shares?: string }
let running: Promise<Fresh> | undefined;
const fetched = new Map<number, number>();
/** Saves newer prices into the book, so both people see them, also offline. Gives the names it could not get. One run at a time. */
export async function refreshPrices(book: Book, put: Put, force = false) {
  if (running) { const r = await running; if (!force) return r; }
  const p = running = refresh(book, put, force);
  try { return await p; } finally { if (running === p) running = undefined; }
}
async function refresh(book: Book, put: Put, force: boolean): Promise<Fresh> {
  const all = Object.values(book.accounts).filter(a => !a.closed).flatMap(a => fundsOf(a).map(f => ({ a, f }))).filter(x => force || x.f.px.date < today() || !x.f.px.prev);
  if (!all.length || (!force && Date.now() - Number(localStorage.getItem('pricesAt') ?? 0) < 3 * 36e5)) return { failed: [] };
  const day: { funds?: string; shares?: string } = {}, seen = (k: keyof typeof day, d: string) => { if (d > (day[k] ?? '')) day[k] = d; };
  const newer = (match: (f: (typeof all)[number]['f']) => boolean, p: Price) => { for (const { a, f } of all) if (match(f) && (p.date > f.px.date || (p.date === f.px.date && (p.nav !== f.px.nav || (p.prev && p.prev !== f.px.prev))))) put(['accounts', a.id, 'funds', f.id, 'px'], p); };
  // After a run where some failed, only those are asked for again.
  const codes = [...new Set(all.flatMap(x => x.f.code ?? []))].filter(c => force || Date.now() - (fetched.get(c) ?? 0) > 3 * 36e5), shares = new Set(all.flatMap(x => x.f.isin ?? []));
  const failed: string[] = [], miss = (match: (f: (typeof all)[number]['f']) => boolean) => () => { failed.push(...new Set(all.filter(x => match(x.f)).map(x => x.f.name))); };
  const list = codes.length ? fundList(true) : undefined;
  await Promise.all([
    ...codes.map(c => latestNav(c, list, turn).then(p => { newer(f => f.code === c, p); seen('funds', p.date); fetched.set(c, Date.now()); }).catch(miss(f => f.code === c))),
    ...(shares.size ? [shareList(true).then(l => { for (const s of l) if (shares.has(s.isin)) { newer(f => f.isin === s.isin, s.px); seen('shares', s.px.date); } }).catch(miss(f => !!f.isin))] : []),
  ]);
  if (!failed.length) localStorage.setItem('pricesAt', String(Date.now()));
  return { failed, ...day };
}

/** What to tell after UPDATE PRICES. */
export const priceNews = ({ failed, funds, shares }: Fresh) => !failed.length ? [funds && `LATEST FUND PRICES: ${showDate(funds)}`, shares && `LATEST SHARE PRICES: ${showDate(shares)}`].filter(Boolean).join('. ') || 'NO PRICES TO UPDATE'
  : `COULD NOT GET ${failed.slice(0, 2).join(', ')}${failed.length > 2 ? ` AND ${failed.length - 2} MORE` : ''}. THE LAST KNOWN PRICES ARE KEPT`;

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
      // The list only counts when it goes back to the entry's day, or a later NAV would be taken for that day's.
      const list = await fundList().catch(() => null);
      let px = list && list.dates[list.dates.length - 1] <= t.date ? navFor(t.date, listed(list, f.code)) : undefined;
      if (!px) {
        await turn();
        const d = await get(`${f.code}?startDate=${t.date}&endDate=${addDays(t.date, 12)}`);
        px = navFor(t.date, (Array.isArray(d?.data) ? d.data : []).flatMap((x: Parameters<typeof readNav>[0]) => readNav(x) ?? []));
      }
      // The entry may have been changed, here or on the other phone, while the price was on its way.
      const live = now().txns.find(x => x.id === t.id);
      if (!px || !live?.lot?.est || live.date !== t.date || live.lot.fund !== t.lot!.fund) return;
      now().saveTxn({ ...live, lot: { acc: live.lot.acc, fund: live.lot.fund, units: unitsFor(live.amount, px.nav, live.to === live.lot.acc), px } }, live);
    } catch { tried.delete(key); }
  }));
}
