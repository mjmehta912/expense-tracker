import type { Account, Book, Recurring, Txn } from './types';
import { addMonths, dayIn, ymOf } from './format';

/** How one entry moves one account. */
export function delta(t: Txn, acc: string): number {
  let d = 0;
  if (t.type === 'ADJUST') return t.to === acc ? t.amount : 0;
  if (t.from === acc) d -= t.amount;
  if (t.to === acc) d += t.type === 'EMI' ? t.principal ?? 0 : t.amount;
  return d;
}

/** Balance at the end of a day. Entries before the opening date are already inside the opening balance. */
export function balance(a: Account, txns: Txn[], upto = '9999-12-31'): number {
  let b = a.opening;
  for (const t of txns) if (t.date >= a.openingDate && t.date <= upto) b += delta(t, a.id);
  return b;
}

/** Money put into an investment, less money taken out. */
export function invested(a: Account, txns: Txn[], upto = '9999-12-31'): number {
  let c = a.cost ?? a.opening;
  for (const t of txns) if (t.type === 'TRANSFER' && t.date >= a.openingDate && t.date <= upto) c += delta(t, a.id);
  return c;
}

export interface CardState { owed: number; billed: number; unbilled: number; stmt: string; due: string; left?: number }
export function cardState(a: Account, txns: Txn[], now: string): CardState {
  const s = a.stmtDay ?? 1, dd = a.dueDay ?? 20;
  let ym = ymOf(now);
  if (dayIn(ym, s) > now) ym = addMonths(ym, -1);
  const stmt = dayIn(ym, s);
  let due = dayIn(ym, dd);
  if (due <= stmt) due = dayIn(addMonths(ym, 1), dd);
  const owed = -balance(a, txns, now);
  let paid = 0;
  for (const t of txns) if (t.date > stmt && t.date <= now && t.date >= a.openingDate) paid += Math.max(0, delta(t, a.id));
  const billed = Math.min(Math.max(0, owed), Math.max(0, -balance(a, txns, stmt) - paid));
  return { owed, billed, unbilled: owed - billed, stmt, due, left: a.limit === undefined ? undefined : a.limit - owed };
}

/** Interest for one month on what is still owed; the rest of the EMI is principal. */
export function splitEmi(owed: number, rate: number, emi: number) {
  const interest = Math.min(emi, Math.round((Math.max(0, owed) * rate) / 1200));
  return { interest, principal: Math.min(Math.max(0, owed), emi - interest) };
}

export const isSpend = (t: Txn) => t.type === 'EXPENSE' || t.type === 'EMI';

export interface MonthSum { income: number; spent: number; invested: number }
export function monthSum(txns: Txn[], ym: string, book: Book): MonthSum {
  const r = { income: 0, spent: 0, invested: 0 };
  const inv = (id?: string) => !!id && book.accounts[id]?.kind === 'INVEST';
  for (const t of txns) {
    if (t.period !== ym) continue;
    if (isSpend(t)) r.spent += t.amount;
    else if (t.type === 'INCOME') r.income += t.amount;
    else if (t.type === 'TRANSFER') r.invested += (inv(t.to) ? t.amount : 0) - (inv(t.from) ? t.amount : 0);
  }
  return r;
}

export function spendBy(txns: Txn[], key: (t: Txn) => string | undefined): [string, number][] {
  const m = new Map<string, number>();
  for (const t of txns) if (isSpend(t)) { const k = key(t) ?? ''; m.set(k, (m.get(k) ?? 0) + t.amount); }
  return [...m].sort((a, b) => b[1] - a[1]);
}

export interface Due { r: Recurring; ym: string; date: string; txn?: Txn; skipped: boolean }
export function duesFor(ym: string, book: Book, txns: Txn[]): Due[] {
  const done = new Map(txns.filter(t => t.rec).map(t => [`${t.rec}|${t.recMonth}`, t]));
  return Object.values(book.recurring)
    .filter(r => ym >= r.start && (!r.end || ym <= r.end))
    .map(r => ({ r, ym, date: dayIn(ym, r.day), txn: done.get(`${r.id}|${ym}`), skipped: !!r.skips?.[ym] }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.r.name.localeCompare(b.r.name));
}
/** Everything unpaid from the last two months through the next month. */
export function openDues(now: string, book: Book, txns: Txn[]): Due[] {
  const m = ymOf(now);
  return [-2, -1, 0, 1].flatMap(n => duesFor(addMonths(m, n), book, txns)).filter(d => !d.txn && !d.skipped);
}

export function totals(book: Book, txns: Txn[], now: string) {
  const r = { bank: 0, cards: 0, invest: 0, loans: 0, net: 0 };
  for (const a of Object.values(book.accounts)) {
    const b = balance(a, txns, now);
    if (a.kind === 'CARD') r.cards -= b; else if (a.kind === 'LOAN') r.loans -= b;
    else if (a.kind === 'INVEST') r.invest += b; else r.bank += b;
    r.net += b;
  }
  return r;
}
