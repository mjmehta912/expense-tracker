import { expect, test } from 'vitest';
import { alerts, kmNow, spentOn } from '../src/lib/garage';
import type { Book, Txn, Vehicle } from '../src/lib/types';
const v = (id: string, x: Partial<Vehicle> = {}): Vehicle => ({ id, name: id, kind: 'CAR', owner: 'A', order: 0, ...x });
const book = (...l: Vehicle[]) => ({ garage: Object.fromEntries(l.map(x => [x.id, x])) }) as unknown as Book, now = '2026-12-25';
const say = (...l: Vehicle[]) => alerts(book(...l), now).map(a => `${a.v.id} ${a.what} ${a.note}${a.late ? ' !' : ''}`);

test('papers: expired, today, soon, far away, sold', () => {
  expect(say(v('a', { due: { INSURANCE: '2026-12-24', PUC: '2026-12-25', TAX: '2027-01-24', FITNESS: '2027-01-25' } }))).toEqual(['a INSURANCE EXPIRED ON 24 DEC 2026 !', 'a PUC DUE TODAY', 'a ROAD TAX DUE IN 30 DAYS']);
  expect(say(v('a', { sold: true, due: { PUC: '2020-01-01' } }), v('b'))).toEqual([]);
});
test('insurance: one line when both covers end together, two when they do not', () => {
  expect(say(v('a', { due: { INSURANCE: '2026-12-30', TP: '2026-12-30' } }))).toEqual(['a INSURANCE DUE IN 5 DAYS']);
  expect(say(v('a', { due: { INSURANCE: '2026-12-20', TP: '2027-01-04' } }))).toEqual(['a OWN DAMAGE INSURANCE EXPIRED ON 20 DEC 2026 !', 'a THIRD PARTY INSURANCE DUE IN 10 DAYS']);
  expect(say(v('a', { due: { INSURANCE: '2026-12-30', TP: '2030-01-01' } }))).toEqual(['a OWN DAMAGE INSURANCE DUE IN 5 DAYS']);
});
test('service: only the newest one counts, by km or by date', () => {
  const old = { id: '1', date: '2026-01-01', work: 'X', km: 10000, next: '2026-07-01', nextKm: 15000 };
  expect(say(v('a', { services: { 1: old } }))).toEqual(['a SERVICE WAS DUE ON 01 JUL 2026 !']);
  expect(say(v('a', { services: { 1: old, 2: { id: '2', date: '2026-07-02', work: 'X', km: 15200, next: '2027-07-01', nextKm: 20000 } } }))).toEqual([]);
  expect(say(v('a', { km: 14600, services: { 1: { ...old, next: undefined } } }))).toEqual(['a SERVICE DUE IN 400 KM']);
  expect(say(v('a', { km: 15100, services: { 1: old } }))).toEqual(['a SERVICE 100 KM OVER !']); expect(kmNow(v('a', { km: 5, services: { 1: old } }))).toBe(10000);
});
test('cost of a vehicle is its spending entries only', () => {
  const t = (type: string, car?: string) => ({ type, car, amount: 1 }) as Txn;
  expect(spentOn('a', [t('EXPENSE', 'a'), t('EMI', 'a'), t('INCOME', 'a'), t('EXPENSE', 'b'), t('EXPENSE')])).toHaveLength(2);
});
