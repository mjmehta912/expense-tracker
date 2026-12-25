import type { Book, Paper, Txn, Vehicle } from './types';
import { daysBetween, showDate } from './format';
import { isSpend } from './ledger';

export const PAPERS: [Paper, string][] = [['INSURANCE', 'INSURANCE'], ['TP', 'THIRD PARTY, IF DIFFERENT'], ['PUC', 'PUC'], ['FITNESS', 'RC / FITNESS'], ['TAX', 'ROAD TAX']];
/** What to show and remind of. One insurance line, or two when own damage and third party end on different days. */
export function papers(v: Vehicle): [string, string | undefined][] {
  const d = v.due ?? {}, two = !!d.TP && d.TP !== d.INSURANCE;
  return PAPERS.filter(([k]) => k !== 'TP' || two).map(([k, l]) => [two && k === 'INSURANCE' ? 'OWN DAMAGE INSURANCE' : k === 'TP' ? 'THIRD PARTY INSURANCE' : l, d[k]]);
}
export const showKm = (n: number) => `${n.toLocaleString('en-IN')} KM`;
export const vehicles = (b: Book) => Object.values(b.garage).sort((x, y) => Number(!!x.sold) - Number(!!y.sold) || x.order - y.order);
export const services = (v: Vehicle) => Object.values(v.services ?? {}).sort((a, b) => b.date.localeCompare(a.date) || (b.km ?? 0) - (a.km ?? 0));
export const kmNow = (v: Vehicle) => Math.max(v.km ?? 0, ...services(v).map(s => s.km ?? 0));
/** Money spent on a vehicle comes only from entries, so a service bill is never counted a second time. */
export const spentOn = (id: string, txns: Txn[]) => txns.filter(t => t.car === id && isSpend(t));

export interface Alert { v: Vehicle; what: string; note: string; date: string; late: boolean }
/** Papers and services that ran out or are due soon. Only the newest service says when the next one is. */
export function alerts(b: Book, now: string, within = 30): Alert[] {
  const r: Alert[] = [];
  for (const v of vehicles(b)) {
    if (v.sold) continue;
    const add = (what: string, date: string | undefined, over: string) => {
      const n = date ? daysBetween(now, date) : Infinity; if (n > within) return;
      r.push({ v, what, date: date!, late: n < 0, note: n < 0 ? `${over} ON ${showDate(date!)}` : n === 0 ? 'DUE TODAY' : `DUE IN ${n} ${n === 1 ? 'DAY' : 'DAYS'}` });
    };
    for (const [l, date] of papers(v)) add(l, date, 'EXPIRED');
    const s = services(v)[0], left = s?.nextKm ? s.nextKm - kmNow(v) : Infinity;
    if (left <= 500) r.push({ v, what: 'SERVICE', date: s.next ?? now, late: left < 0, note: left < 0 ? `${showKm(-left)} OVER` : `DUE IN ${showKm(left)}` });
    else add('SERVICE', s?.next, 'WAS DUE');
  }
  return r.sort((a, b) => a.date.localeCompare(b.date));
}

export const MAX_FILE = 900_000;
/** Photos are redrawn smaller, which also drops the place they were taken. PDFs stay as they are, so big ones are refused. */
export async function readDoc(f: File): Promise<{ type: string; data: Uint8Array }> {
  const raw = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
  if (new TextDecoder().decode(await raw(f.slice(0, 5))) === '%PDF-') {
    if (f.size > MAX_FILE) throw new Error(`THIS PDF IS ${(f.size / 1e6).toFixed(1)} MB. THE LIMIT IS 0.9 MB. ADD A PHOTO OR SCREENSHOT OF IT INSTEAD.`);
    return { type: 'application/pdf', data: await raw(f) };
  }
  const img = await createImageBitmap(f).catch(() => { throw new Error('THIS FILE CANNOT BE READ. CHOOSE A PHOTO OR A PDF.'); });
  for (const side of [2200, 1700, 1200, 800]) for (const q of [0.82, 0.6]) {
    const k = Math.min(1, side / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', q));
    if (b && b.size <= MAX_FILE) return { type: 'image/jpeg', data: await raw(b) };
  }
  throw new Error('THIS PHOTO IS TOO LARGE. TRY A SMALLER ONE.');
}
