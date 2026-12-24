import { expect, test } from 'vitest';
import { balance, cardState, detach, duesFor, flow, invested, emisLeft, monthSum, owedFor, splitEmi, totals } from '../src/lib/ledger';
import { addMonths, clean, dayIn, inr, toPaise } from '../src/lib/format';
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
