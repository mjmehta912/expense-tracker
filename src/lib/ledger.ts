import type { Account, Book, Fund, Recurring, Txn } from './types';
import { addDays, addMonths, dayIn, monthsBetween, ymOf } from './format';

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
  if (fundsOf(a).length) return fundState(a, txns, upto).value;
  let b = a.opening;
  for (const t of txns) if (t.date >= a.openingDate && t.date <= upto) b += delta(t, a.id);
  return b;
}

/** Money put into an investment, less money taken out. Value updates are not money put in. */
export function invested(a: Account, txns: Txn[], upto = '9999-12-31'): number {
  if (fundsOf(a).length) return fundState(a, txns, upto).put;
  let c = a.cost ?? a.opening;
  for (const t of txns) if (t.type !== 'ADJUST' && t.date >= a.openingDate && t.date <= upto) c += delta(t, a.id);
  return c;
}

export const fundsOf = (a: Account): Fund[] => (a.kind === 'INVEST' ? Object.values(a.funds ?? {}).filter(f => (f.code || f.isin) && f.px?.nav > 0) : []).sort((x, y) => x.name.localeCompare(y.name));
/** "1,152.347" -> units. Null when it is not a number. */
export const toUnits = (s: string) => { const v = s.replace(/[,\s]/g, ''); return /^(\d+(\.\d{0,4})?|\.\d{1,4})$/.test(v) ? parseFloat(v) : null; };
/** Units a fund house gives for an amount. Buying loses 0.005% to stamp duty. */
export const unitsFor = (paise: number, nav: number, buy: boolean) => Math.round((Math.abs(paise) / 100 / (buy ? 1.00005 : 1) / nav) * 1e3) / 1e3;
const u4 = (n: number) => Math.round(n * 1e4) / 1e4;
/**
 * An account that lists its funds. Money moved in before the list was made is already inside the units typed;
 * later money counts through its lot, or as loose money until a fund is chosen. Prices are always the latest.
 */
export function fundState(a: Account, txns: Txn[], upto = '9999-12-31') {
  const rows = fundsOf(a).map(f => ({ f, units: f.units, cost: f.cost, value: 0 })), by = new Map(rows.map(r => [r.f.id, r]));
  let loose = 0, put = rows.reduce((s, r) => s + r.cost, 0);
  for (const t of txns) {
    const d = delta(t, a.id); if (!d || t.date < a.openingDate) continue;
    const lot = t.lot?.acc === a.id ? t.lot : undefined, row = lot && by.get(lot.fund), counted = lot ? !!row : t.at > (a.fundsAt ?? 0), on = t.date <= upto, adj = t.type === 'ADJUST';
    // Works back to the money put in before all entries, so past periods still add up.
    if (!counted && !adj) put -= d;
    if (counted && adj) put += d;
    if (on && !adj) put += d;
    if (!counted || !on) continue;
    if (row) { row.cost += d; row.units += Math.sign(d) * lot!.units; } else loose += d;
  }
  for (const r of rows) { r.units = u4(r.units); r.value = Math.round(r.units * r.f.px.nav * 100); }
  return { rows, loose, put, value: rows.reduce((s, r) => s + r.value, loose) };
}

export interface Flow { opening: number; incoming: number; outgoing: number; closing: number }
/** Opening and closing for a period. Investments show the amount invested, not market value. */
export function flow(a: Account, txns: Txn[], from: string, to: string): Flow {
  const inv = a.kind === 'INVEST', at = inv ? invested : balance;
  const r = { opening: at(a, txns, addDays(from, -1)), incoming: 0, outgoing: 0, closing: at(a, txns, to) };
  for (const t of txns) {
    if (t.date < from || t.date > to || t.date < a.openingDate || (inv && t.type === 'ADJUST')) continue;
    const d = delta(t, a.id); if (d > 0) r.incoming += d; else r.outgoing -= d;
  }
  return r;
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
  const principal = Math.min(Math.max(0, owed), emi - interest);
  // Let the last EMI clear the paise left over from rounding.
  return { interest, principal: owed - principal < 100 ? Math.min(Math.max(0, owed), emi) : principal };
}
/** What is owed today when this many EMIs are still to be paid. */
export function owedFor(emi: number, left: number, rate: number) {
  const i = rate / 1200;
  return Math.round(i ? (emi * (1 - (1 + i) ** -left)) / i : emi * left);
}
/** EMIs still to pay on a loan, from its repeating item. */
export function emisLeft(loan: string, book: Book, txns: Txn[]) {
  const r = Object.values(book.recurring).find(x => x.type === 'EMI' && x.to === loan && x.end);
  if (!r) return undefined;
  const done = new Set(txns.filter(t => t.rec === r.id).map(t => t.recMonth));
  let left = 0;
  for (let m = r.start; m <= r.end!; m = addMonths(m, r.every ?? 1)) if (!done.has(m)) left++;
  return { left, end: r.end! };
}

export const isSpend = (t: Txn) => t.type === 'EXPENSE' || t.type === 'EMI';

export const catKey = (t: Txn) => t.cat ?? (t.type === 'EMI' ? 'EMI' : '');
export const catName = (b: Book, k: string) => b.categories[k]?.name ?? (k === 'EMI' ? 'LOAN EMI' : 'NO CATEGORY');
export const between = (txns: Txn[], from: string, to: string) => txns.filter(t => t.date >= from && t.date <= to);

export interface MonthSum { income: number; spent: number; invested: number }
export function monthSum(txns: Txn[], ym: string, book: Book): MonthSum { return sum(txns.filter(t => ymOf(t.date) === ym), book); }
export function sum(txns: Txn[], book: Book): MonthSum {
  const r = { income: 0, spent: 0, invested: 0 };
  const inv = (id?: string) => !!id && book.accounts[id]?.kind === 'INVEST';
  for (const t of txns) {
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

export interface Due { r: Recurring; ym: string; date: string; amount: number; txn?: Txn; skipped: boolean }
/** The last EMI asks only for what clears the loan, as banks often make it a rupee or two smaller. */
function dueAmount(r: Recurring, ym: string, book: Book, txns: Txn[], done: Map<string, Txn>) {
  const l = r.type === 'EMI' && r.to ? book.accounts[r.to] : undefined, step = r.every ?? 1;
  if (!l || !r.end || addMonths(ym, step) <= r.end) return r.amount;
  let owed = -balance(l, txns);
  for (let m = r.start; m < ym; m = addMonths(m, step)) if (!done.has(`${r.id}|${m}`) && !r.skips?.[m]) owed -= splitEmi(owed, l.rate ?? 0, r.amount).principal;
  const clear = owed + splitEmi(owed, l.rate ?? 0, r.amount).interest;
  return owed > 0 && r.amount - clear >= 100 ? clear : r.amount;
}
export function duesFor(ym: string, book: Book, txns: Txn[]): Due[] {
  const done = new Map(txns.filter(t => t.rec).map(t => [`${t.rec}|${t.recMonth}`, t]));
  return Object.values(book.recurring)
    .filter(r => ym >= r.start && (!r.end || ym <= r.end) && monthsBetween(r.start, ym) % (r.every ?? 1) === 0)
    .map(r => { const txn = done.get(`${r.id}|${ym}`); return { r, ym, date: dayIn(ym, r.day), amount: txn?.amount ?? dueAmount(r, ym, book, txns, done), txn, skipped: !!r.skips?.[ym] }; })
    .sort((a, b) => a.date.localeCompare(b.date) || a.r.name.localeCompare(b.r.name));
}
/** Everything unpaid from the last two months through the next month. */
export function openDues(now: string, book: Book, txns: Txn[]): Due[] {
  const m = ymOf(now);
  return [-2, -1, 0, 1].flatMap(n => duesFor(addMonths(m, n), book, txns)).filter(d => !d.txn && !d.skipped);
}

/**
 * Deleting an account removes its own entries. Entries that also touched another account are
 * rewritten so that the other account's balance does not change.
 */
export function detach(id: string, txns: Txn[], book: Book, emiCat?: string): { gone: Txn[]; changed: Txn[] } {
  const gone: Txn[] = [], changed: Txn[] = [], name = book.accounts[id]?.name ?? '';
  for (const t of txns) {
    if (t.from !== id && t.to !== id) continue;
    const other = t.from === id ? t.to : t.from;
    if (!other || other === id || !book.accounts[other]) { gone.push(t); continue; }
    const base = { id: t.id, date: t.date, who: t.who, by: t.by, at: t.at, payee: t.payee };
    if (t.type === 'EMI' && t.to === id) changed.push({ ...base, type: 'EXPENSE', amount: t.amount, from: other, cat: t.cat ?? emiCat, note: t.note, rec: t.rec, recMonth: t.recMonth });
    else changed.push({ ...base, type: 'ADJUST', amount: delta(t, other), to: other, lot: t.lot?.acc === other ? t.lot : undefined, note: `${t.from === id ? 'FROM' : 'TO'} ${name} (DELETED)` });
  }
  return { gone, changed };
}

export function totals(book: Book, txns: Txn[], now: string) {
  const r = { bank: 0, cards: 0, invest: 0, put: 0, loans: 0, assets: 0, debts: 0, net: 0 };
  for (const a of Object.values(book.accounts)) {
    const b = balance(a, txns, now);
    if (a.kind === 'CARD') r.cards -= b; else if (a.kind === 'LOAN') r.loans -= b;
    else if (a.kind === 'INVEST') { r.invest += b; r.put += invested(a, txns, now); } else r.bank += b;
    r.net += b;
  }
  r.assets = r.bank + r.invest; r.debts = r.cards + r.loans;
  return r;
}
