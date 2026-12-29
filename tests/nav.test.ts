import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fundList, latestNav, plainName, priceNews, refreshPrices, searchFunds, settleUnits } from '../src/lib/nav';
import type { Book, Txn } from '../src/lib/types';

const book = (codes: number[]) => ({ accounts: { a: { id: 'a', kind: 'INVEST', funds: Object.fromEntries(codes.map(c => [c, { id: String(c), code: c, name: `FUND ${c}`, units: 1, cost: 1, px: { nav: 1, date: '2026-01-01' } }])) } } }) as unknown as Book;
const good = () => new Response(JSON.stringify({ data: [{ date: '24-12-2026', nav: '50' }, { date: '23-12-2026', nav: '49' }] }));
const codeOf = (u: string) => Number(/mf\/(\d+)/.exec(u)![1]);
const mock = (f: (code: number, n: number) => Response | Error) => { const seen: number[] = []; vi.stubGlobal('fetch', async (u: string) => { const c = codeOf(u); seen.push(c); const r = f(c, seen.filter(x => x === c).length); if (r instanceof Error) throw r; return r; }); return seen; };
const run = async <T,>(p: Promise<T>) => { await vi.runAllTimersAsync(); return p; };
beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-25T10:00:00Z') }); const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) }); vi.stubGlobal('navigator', { onLine: true }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('a refused or dropped NAV request is asked again', async () => {
  mock((c, n) => (n > 2 ? good() : c === 1 ? new Response('', { status: 429 }) : new TypeError('Failed to fetch')));
  const put = vi.fn(); expect(await run(refreshPrices(book([1, 2]), put))).toEqual({ failed: [], funds: '2026-12-24' });
  expect(put).toHaveBeenCalledTimes(2); expect(put).toHaveBeenCalledWith(['accounts', 'a', 'funds', '1', 'px'], { nav: 50, date: '2026-12-24', prev: 49 });
});
test('a fund that fails is named, the others are saved, and only it is asked for next time', async () => {
  let down = true; const seen = mock(c => (c === 12 && down ? new Response('', { status: 404 }) : good())), put = vi.fn(), b = book([11, 12, 13]);
  expect(await run(refreshPrices(b, put))).toMatchObject({ failed: ['FUND 12'] }); expect(put).toHaveBeenCalledTimes(2);
  down = false; seen.length = 0; expect(await run(refreshPrices(b, put))).toMatchObject({ failed: [] }); expect(seen).toEqual([12]);
});
test('requests are spread out', async () => {
  const at: number[] = []; mock(() => { at.push(Date.now()); return good(); });
  await run(refreshPrices(book(Array.from({ length: 30 }, (_, i) => 100 + i)), vi.fn()));
  expect(at).toHaveLength(30); expect(Math.min(...at.slice(1).map((t, i) => t - at[i]))).toBeGreaterThanOrEqual(149);
});
const withList = (list: object, service: () => Response) => { const asked: string[] = []; vi.stubGlobal('fetch', async (u: string) => { if (u.endsWith('funds.json')) return new Response(JSON.stringify(list)); asked.push(u); return service(); }); return asked; };
test('AMFI prices are used when the service is behind, and the service is not asked when AMFI is current', async () => {
  vi.setSystemTime(new Date('2026-12-29T06:00:00Z'));
  const asked = withList({ dates: ['2026-12-28', '2026-12-27', '2026-12-24'], navs: { 21: [96.0388, 0, 95.6431], 22: [0, 0, 49.5] } }, good), put = vi.fn();
  expect(await run(refreshPrices(book([21, 22, 23]), put, true))).toEqual({ failed: [], funds: '2026-12-28' });
  expect(put).toHaveBeenCalledWith(['accounts', 'a', 'funds', '21', 'px'], { nav: 96.0388, date: '2026-12-28', prev: 95.6431 });
  expect(put).toHaveBeenCalledWith(['accounts', 'a', 'funds', '23', 'px'], { nav: 50, date: '2026-12-24', prev: 49 });
  expect([...new Set(asked.map(codeOf))].sort()).toEqual([22, 23]);
});
test('an older AMFI price gives way to a newer one, and stands when the service is down', async () => {
  const list = Promise.resolve({ dates: ['2026-12-22'], navs: { 31: [48] } });
  withList({}, good); expect(await run(latestNav(31, list))).toMatchObject({ nav: 50, date: '2026-12-24' });
  withList({}, () => new Response('', { status: 404 })); expect(await run(latestNav(31, list))).toMatchObject({ nav: 48, date: '2026-12-22' });
});
const settle = async (date: string) => {
  const t = { id: 's' + date, date, amount: 100000, to: 'a', lot: { acc: 'a', fund: '41', units: 1, est: true } }, b = book([41]); b.accounts.a.funds!['41'].px.date = '2026-12-28';
  const saveTxn = vi.fn(); await run(settleUnits(() => ({ book: b, txns: [t] as unknown as Txn[], saveTxn }))); return saveTxn.mock.calls[0]?.[0].lot.px;
};
test('SIP units use the AMFI list only when it goes back to the day of the SIP', async () => {
  vi.setSystemTime(new Date('2026-12-29T06:00:00Z'));
  withList({ dates: ['2026-12-28', '2026-12-24'], navs: { 41: [60, 55] } }, () => new Response(JSON.stringify({ data: [{ date: '21-12-2026', nav: '40' }] }))); await run(fundList(true));
  expect(await settle('2026-12-25')).toEqual({ nav: 60, date: '2026-12-28' }); expect(await settle('2026-12-20')).toEqual({ nav: 40, date: '2026-12-21' });
});
test('the message gives the day of the prices, or names what is missing', () => {
  expect(priceNews({ failed: [], funds: '2026-12-24', shares: '2026-12-28' })).toMatch(/^LATEST FUND PRICES: .*24.*LATEST SHARE PRICES: .*28/); expect(priceNews({ failed: ['A', 'B', 'C'] })).toBe('COULD NOT GET A, B AND 1 MORE. THE LAST KNOWN PRICES ARE KEPT');
});
test('fund search copes with short names and extra or wrong words', async () => {
  const all = ['ICICI Prudential Aggressive Hybrid Active FOF - Regular Plan - Growth', 'ICICI Prudential Aggressive Hybrid Active FOF - Direct Plan - Growth', 'Parag Parikh Flexi Cap Fund - Direct Plan - Growth'].map((schemeName, i) => ({ schemeCode: i + 1, schemeName }));
  vi.stubGlobal('fetch', async (u: string) => { const w = new URL(u).searchParams.get('q')!.toLowerCase().split(/\s+/); return new Response(JSON.stringify(all.filter(s => w.every(x => s.schemeName.toLowerCase().includes(x))))); });
  const codes = async (q: string) => (await run(searchFunds(q))).map(s => s.code);
  expect(await codes('icici pr aggressive hybrid fund  active fof regular growth')).toEqual([1]);
  expect(await codes('ICICI PRU AGGRESSIVE HYBRID MULTI ACTIVE FUND OF FUND REGULAR')).toEqual([1]);
  expect(await codes('ppfas flexi cap')).toEqual([3]); expect(await codes('parag parikh flexi cap regular')).toEqual([]); expect(await codes('zzz')).toEqual([]);
  expect(plainName('HDFC Large & Mid-Cap Fund')).toEqual(['hdfc', 'large', '&', 'mid', 'cap']);
});
