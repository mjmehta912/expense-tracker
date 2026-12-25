import { expect, test } from 'vitest';
import { balance, cardState, detach, duesFor, flow, invested, emisLeft, baseCost, fundState, held, holdings, ours, monthSum, owedFor, splitEmi, totals, unitsFor, usable } from '../src/lib/ledger';
import { addMonths, clean, dayIn, inr, toPaise } from '../src/lib/format';
import { findShares, navFor, readNav, readShares } from '../src/lib/nav';
import type { Account, Book, Txn } from '../src/lib/types';

const acc = (id: string, kind: Account['kind'], opening: number, x: Partial<Account> = {}): Account =>
  ({ id, name: id, kind, owner: 'p1', opening, openingDate: '2026-12-01', order: 0, ...x });
let n = 0;
const tx = (type: Txn['type'], date: string, amount: number, x: Partial<Txn> = {}): Txn =>
  ({ id: 't' + n++, type, date, amount, who: 'p1', by: 'u', at: 0, ...x });

const bank = acc('b', 'BANK', 100000), card = acc('c', 'CARD', -20000, { limit: 100000, stmtDay: 15, dueDay: 5 });
const mf = acc('m', 'INVEST', 60000, { cost: 50000 }), loan = acc('l', 'LOAN', -1200000, { rate: 12 });
const book: Book = { people: { p1: { name: 'A' }, p2: { name: 'B' } }, accounts: { b: bank, c: card, m: mf, l: loan }, categories: {}, recurring: {}, budgets: {}, goals: {} };

test('paying a card bill is not spending', () => {
  const t = [tx('EXPENSE', '2026-12-10', 5000, { from: 'c' }), tx('TRANSFER', '2026-12-20', 25000, { from: 'b', to: 'c' })];
  expect(monthSum(t, '2026-12', book)).toEqual({ income: 0, spent: 5000, invested: 0 });
  expect(balance(card, t)).toBe(0); expect(balance(bank, t)).toBe(75000);
});
test('card billed and unbilled', () => {
  const t = [tx('EXPENSE', '2026-12-10', 5000, { from: 'c' }), tx('EXPENSE', '2026-12-18', 3000, { from: 'c' }), tx('TRANSFER', '2026-12-20', 10000, { from: 'b', to: 'c' })];
  expect(cardState(card, t, '2026-12-23')).toEqual({ owed: 18000, billed: 15000, unbilled: 3000, stmt: '2026-12-15', due: '2027-01-05', left: 82000 });
});
test('a card without both bill days has no bill and no due date', () => {
  const t = [tx('EXPENSE', '2026-12-10', 5000, { from: 'c' })], none = { owed: 25000, billed: 0, unbilled: 25000, stmt: '', due: '', left: 75000 };
  expect(cardState({ ...card, stmtDay: undefined, dueDay: undefined }, t, '2026-12-23')).toEqual(none);
  expect(cardState({ ...card, dueDay: undefined }, t, '2026-12-23')).toEqual(none);
});
test('emi splits, loan falls by principal, whole emi is spending', () => {
  const s = splitEmi(1200000, 12, 50000);
  expect(s).toEqual({ interest: 12000, principal: 38000 });
  const t = [tx('EMI', '2026-12-05', 50000, { from: 'b', to: 'l', principal: s.principal })];
  expect(balance(loan, t)).toBe(-1162000); expect(balance(bank, t)).toBe(50000);
  expect(monthSum(t, '2026-12', book).spent).toBe(50000);
  expect(splitEmi(1000, 12, 50000).principal).toBe(1000);
});
test('investing moves money, a new value changes gain only', () => {
  const t = [tx('TRANSFER', '2026-12-05', 10000, { from: 'b', to: 'm' }), tx('ADJUST', '2026-12-06', 2500, { to: 'm' })];
  expect(monthSum(t, '2026-12', book)).toEqual({ income: 0, spent: 0, invested: 10000 });
  expect([balance(mf, t), invested(mf, t)]).toEqual([72500, 60000]);
  const w = totals(book, t, '2026-12-31'); expect(w.assets - w.debts).toBe(w.net); expect(w.assets).toBe(w.bank + w.invest);
  expect(w.net).toBe(100000 - 20000 + 60000 - 1200000 + 2500);
});
test('entries before the opening date do not move the balance', () =>
  expect(balance(bank, [tx('EXPENSE', '2026-11-30', 5000, { from: 'b' })])).toBe(100000));
test('last day, short months, year wrap', () => {
  expect(dayIn('2027-02', 0)).toBe('2027-02-28'); expect(dayIn('2027-02', 31)).toBe('2027-02-28');
  expect(addMonths('2026-12', 1)).toBe('2027-01'); expect(addMonths('2026-01', -1)).toBe('2025-12');
});
test('a bill is settled for its own month even when paid late', () => {
  const b = { ...book, recurring: { r: { id: 'r', name: 'R', type: 'EXPENSE' as const, amount: 1, day: 0, start: '2026-11', who: 'p1' as const } } };
  const t = [tx('EXPENSE', '2027-01-02', 1, { rec: 'r', recMonth: '2026-12' })];
  expect(duesFor('2026-12', b, t)[0].txn).toBeTruthy(); expect(duesFor('2027-01', b, t)[0].txn).toBeUndefined();
  expect(duesFor('2026-10', b, t)).toEqual([]);
});
test('text and money input', () => {
  expect(clean('  big   bazaar ')).toBe('BIG BAZAAR');
  expect(toPaise('₹1,20,000.50')).toBe(12000050); expect(toPaise('120+45.5')).toBe(16550);
  expect(toPaise('abc')).toBeNull(); expect(toPaise('')).toBeNull(); expect(toPaise('0.29')).toBe(29);
  expect(inr(12000050)).toBe('₹1,20,000.50'); expect(inr(-500)).toBe('−₹5');
});

test('opening + incoming - outgoing = closing, for every kind of account', () => {
  const t = [tx('INCOME', '2026-12-31', 7000, { to: 'b' }), tx('EXPENSE', '2027-01-03', 500, { from: 'b' }), tx('EXPENSE', '2027-01-04', 900, { from: 'c' }), tx('TRANSFER', '2027-01-05', 10000, { from: 'b', to: 'm' }), tx('ADJUST', '2027-01-06', 999, { to: 'm' }), tx('EXPENSE', '2027-02-01', 1, { from: 'b' })];
  for (const a of [bank, card, mf, loan]) { const f = flow(a, t, '2027-01-01', '2027-01-31'); expect(f.opening + f.incoming - f.outgoing).toBe(f.closing); }
  expect(flow(bank, t, '2027-01-01', '2027-01-31')).toEqual({ opening: 107000, incoming: 0, outgoing: 10500, closing: 96500 });
  expect(flow(mf, t, '2027-01-01', '2027-01-31')).toEqual({ opening: 50000, incoming: 10000, outgoing: 0, closing: 60000 });
});
test('no start date counts every entry', () => expect(balance({ ...bank, openingDate: '' }, [tx('EXPENSE', '2020-01-01', 5000, { from: 'b' })])).toBe(95000));
test('deleting an account never changes another balance', () => {
  const t = [tx('EXPENSE', '2026-12-02', 100, { from: 'b' }), tx('TRANSFER', '2026-12-03', 700, { from: 'b', to: 'c' }), tx('TRANSFER', '2026-12-04', 300, { from: 'm', to: 'b' }), tx('EMI', '2026-12-05', 5000, { from: 'b', to: 'l', principal: 4000 }), tx('EXPENSE', '2026-12-06', 50, { from: 'c' })];
  for (const id of ['b', 'c', 'm', 'l']) {
    const { gone, changed } = detach(id, t, book), g = new Set(gone.map(x => x.id)), c = new Map(changed.map(x => [x.id, x]));
    const after = t.filter(x => !g.has(x.id)).map(x => c.get(x.id) ?? x);
    expect(after.some(x => x.from === id || x.to === id)).toBe(false);
    for (const a of [bank, card, mf, loan]) if (a.id !== id) expect(balance(a, after)).toBe(balance(a, t));
  }
  expect(monthSum(t.map(x => detach('l', t, book).changed.find(y => y.id === x.id) ?? x), '2026-12', book).spent).toBe(5150);
});

test('a loan joined midway: 5 EMIs left are worked out and end at exactly zero', () => {
  expect(owedFor(1000000, 5, 0)).toBe(5000000);
  for (const rate of [0, 9, 12.75, 24]) {
    const l = acc('l', 'LOAN', -owedFor(1000000, 5, rate), { openingDate: '' });
    const b: Book = { ...book, accounts: { l }, recurring: { r: { id: 'r', name: 'R', type: 'EMI', amount: 1000000, day: 5, start: '2027-01', end: '2027-05', to: 'l', who: 'p1' } } };
    const t: Txn[] = [];
    for (let i = 1; i <= 5; i++) { expect(emisLeft('l', b, t)!.left).toBe(6 - i); t.push(tx('EMI', `2027-0${i}-05`, 1000000, { to: 'l', principal: splitEmi(-balance(l, t), rate, 1000000).principal, rec: 'r', recMonth: `2027-0${i}` })); }
    expect(balance(l, t)).toBe(0); expect(emisLeft('l', b, t)!.left).toBe(0); expect(duesFor('2027-06', b, t)).toEqual([]);
  }
});
test('the last EMI is a rupee smaller when the amount owed says so', () => {
  const l = acc('l', 'LOAN', -3805900, { rate: 0 });
  const b: Book = { ...book, accounts: { l }, recurring: { r: { id: 'r', name: 'R', type: 'EMI', amount: 761200, day: 5, start: '2027-01', end: '2027-05', to: 'l', who: 'p1' } } };
  const t: Txn[] = [], months = [1, 2, 3, 4, 5].map(i => `2027-0${i}`), want = [761200, 761200, 761200, 761200, 761100];
  expect(months.map(m => duesFor(m, b, t)[0].amount)).toEqual(want);
  for (const m of months) { const a = duesFor(m, b, t)[0].amount; t.push(tx('EMI', `${m}-05`, a, { to: 'l', principal: splitEmi(-balance(l, t), 0, a).principal, rec: 'r', recMonth: m })); }
  expect(t.map(x => x.amount)).toEqual(want); expect(balance(l, t)).toBe(0);
});
test('quarterly salary comes up every third month, across the year end', () => {
  const b: Book = { ...book, recurring: { q: { id: 'q', name: 'Q', type: 'INCOME', amount: 1, day: 10, start: '2026-10', every: 3, to: 'b', who: 'p1' } } };
  expect(['2026-07', '2026-10', '2026-11', '2026-12', '2027-01', '2027-04', '2027-05'].filter(m => duesFor(m, b, []).length)).toEqual(['2026-10', '2027-01', '2027-04']);
});

const F = (id: string, units: number, cost: number, nav: number) => ({ id, code: 1, name: id, units, cost, px: { nav, date: '2026-12-22' } });
const listed = acc('m', 'INVEST', 60000, { cost: 50000, openingDate: '', fundsAt: 100, funds: { f: F('f', 100, 900000, 96.2368), g: F('g', 10.5, 10000, 20) } });
const lot = (fund: string, units: number) => ({ lot: { acc: 'm', fund, units } });
test('a fund list replaces the typed total, and older entries are not counted again', () => {
  const t = [tx('TRANSFER', '2026-12-01', 5000, { from: 'b', to: 'm', at: 50 }), tx('ADJUST', '2026-12-02', 777, { to: 'm', at: 60 })];
  expect(balance(listed, t)).toBe(962368 + 21000); expect(invested(listed, t)).toBe(910000);
  expect(balance({ ...listed, funds: {} }, t)).toBe(65777);
});
test('a SIP adds units to its fund; without a fund it still counts as money', () => {
  const t = [tx('TRANSFER', '2026-12-10', 100000, { from: 'b', to: 'm', at: 200, ...lot('f', 10.391) }), tx('TRANSFER', '2026-12-11', 3000, { from: 'b', to: 'm', at: 201 }), tx('TRANSFER', '2026-12-12', 9000, { from: 'b', to: 'm', at: 202, ...lot('NONE', 0) })];
  const s = fundState(listed, t);
  expect([s.rows[0].units, s.rows[0].cost, s.loose, s.put]).toEqual([110.391, 1000000, 3000, 1013000]);
  expect(s.value).toBe(Math.round(110.391 * 9623.68) + 21000 + 3000);
  const sold2 = tx('TRANSFER', '2026-12-13', 50000, { from: 'm', to: 'b', at: 203, ...lot('f', 5) }), sold = fundState(listed, [...t, sold2]);
  const out = Math.round(1000000 * 5 / 110.391);
  expect([sold.rows[0].units, sold.rows[0].cost, sold.booked]).toEqual([105.391, 1000000 - out, 50000 - out]); expect(held(listed, [...t, sold2]).booked).toBe(50000 - out);
  // Moving to another listed account: its lot belongs to the other side, so here it is money that left.
  expect(fundState(listed, [tx('TRANSFER', '2026-12-13', 500, { from: 'm', to: 'z', at: 203, lot: { acc: 'z', fund: 'f', units: 1 } })]).loose).toBe(-500);
});
test('opening + incoming - outgoing = closing with a fund list too', () => {
  const t = [tx('TRANSFER', '2026-11-05', 4000, { from: 'b', to: 'm', at: 50 }), tx('TRANSFER', '2026-12-10', 100000, { from: 'b', to: 'm', at: 200, ...lot('f', 10) }), tx('TRANSFER', '2027-01-03', 700, { from: 'm', to: 'b', at: 201, ...lot('g', 1) }), tx('ADJUST', '2026-12-15', 50, { to: 'm', at: 202, ...lot('f', 1) })];
  for (const [a, b] of [['2026-11-01', '2026-11-30'], ['2026-12-01', '2026-12-31'], ['2027-01-01', '2027-01-31']]) { const f = flow(listed, t, a, b); expect(f.opening + f.incoming - f.outgoing).toBe(f.closing); }
  const s = fundState(listed, t); expect(s.put).toBe(s.rows.reduce((x, r) => x + r.cost, s.loose) - s.booked); expect(flow(listed, t, '2027-01-01', '2027-01-31').closing).toBe(s.put);
});
test('deleting the bank account keeps the units its SIP bought', () => {
  const t = [tx('TRANSFER', '2026-12-10', 100000, { from: 'b', to: 'm', at: 200, ...lot('f', 10) })], b = { ...book, accounts: { ...book.accounts, m: listed } };
  const after = detach('b', t, b).changed; expect(balance(listed, after)).toBe(balance(listed, t)); expect(invested(listed, after)).toBe(invested(listed, t));
});
test('a price reply is checked before it is used', () => {
  expect(readNav({ date: '22-12-2026', nav: '96.23680' })).toEqual({ nav: 96.2368, date: '2026-12-22' });
  for (const x of [undefined, {}, { date: '22-12-2026', nav: 'N.A.' }, { date: '22-12-2026', nav: '0' }, { date: '2026-12-22', nav: '5' }]) expect(readNav(x)).toBeNull();
});
test('SIP units use the NAV of the day the money went, or the next one published', () => {
  const h = [{ date: '2026-12-21', nav: 96.4192 }, { date: '2026-12-18', nav: 96.5337 }, { date: '2026-12-17', nav: 96.4442 }];
  expect(navFor('2026-12-18', h)!.nav).toBe(96.5337); expect(navFor('2026-12-19', h)!.date).toBe('2026-12-21'); expect(navFor('2026-12-22', h)).toBeUndefined();
  expect(unitsFor(500000, 96.5337, true)).toBe(51.793); expect(unitsFor(-500000, 100, false)).toBe(50);
});
test('share list: checked, and the exact symbol is found first', () => {
  const l = readShares({ date: '2026-12-23', rows: [['I1', 'TATAPOWER', 'TATA POWER CO LTD', 400], ['I2', 'TATA', 'SOMETHING', 5, '2026-12-20'], ['I3', 'BAD', 'NO PRICE', 0], 'junk'] });
  expect(l.map(x => x.px.date)).toEqual(['2026-12-23', '2026-12-20']);
  expect(findShares(l, 'tata').map(x => x.symbol)).toEqual(['TATA', 'TATAPOWER']); expect(findShares(l, 'power tata')).toHaveLength(1);
  expect(() => readShares({})).toThrow();
});
test('typing a new cost after a sale comes out as typed', () => {
  const t = [tx('TRANSFER', '2026-12-10', 100000, { from: 'b', to: 'm', at: 200, ...lot('f', 10) }), tx('TRANSFER', '2026-12-11', 50000, { from: 'm', at: 201, ...lot('f', 55) })], f = listed.funds!.f;
  const cost = baseCost(listed, t, f, 777700); expect(fundState({ ...listed, funds: { f: { ...f, cost } } }, t).rows[0].cost).toBe(777700);
});
test('family accounts are tracked but never counted as ours', () => {
  const dad = { ...listed, id: 'd', family: 'DAD', funds: { f: { ...F('f', 100, 900000, 110), isin: 'X', px: { nav: 110, date: '2026-12-22', prev: 100 } } } }, dadBank = acc('db', 'BANK', 500000, { family: 'DAD' });
  const b = { ...book, accounts: { ...book.accounts, d: dad, db: dadBank } };
  const t = [tx('TRANSFER', '2026-12-10', 110000, { to: 'd', at: 200, lot: { acc: 'd', fund: 'f', units: 10 } }), tx('EXPENSE', '2026-12-11', 700, { from: 'db' }), tx('INCOME', '2026-12-11', 900, { to: 'db' }), tx('EXPENSE', '2026-12-12', 50, { from: 'b' }), tx('TRANSFER', '2026-12-13', 1000, { from: 'b', to: 'db' })];
  expect(balance(dad, t)).toBe(1210000); expect(holdings(dad, t, '2026-12-31')).toMatchObject([{ units: 110, cost: 1010000, value: 1210000, day: 110000 }]);
  expect(totals(b, t, '2026-12-31')).toEqual(totals(book, [t[3], t[4]], '2026-12-31'));
  expect(ours(b, t).map(x => x.amount)).toEqual([50, 1000]); expect(monthSum(ours(b, t), '2026-12', b)).toEqual({ income: 0, spent: 50, invested: 0 });
});
test('minimum balance lowers what is usable, never the net worth', () => {
  const lo = { ...bank, min: 30000 }, hi = { ...acc('h', 'BANK', 5000), min: 10000 }, b = { ...book, accounts: { b: lo, h: hi, k: acc('k', 'CASH', 700) } };
  expect([usable(lo, []), usable(hi, []), usable(bank, [])]).toEqual([70000, -5000, 100000]);
  const t = totals(b, [], '2026-12-31'); expect([t.free, t.bank, t.net]).toEqual([70700, 105700, 105700]);
});
