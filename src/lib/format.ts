export const clean = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toUpperCase();
export const newId = () => {
  const a = crypto.getRandomValues(new Uint8Array(12));
  return 'x' + Array.from(a, b => (b % 36).toString(36)).join('');
};

/** "1,200", "120+45.50" -> paise. Null when it is not a number. */
export function toPaise(s: string): number | null {
  const parts = s.replace(/[₹,\s]/g, '').split('+');
  let sum = 0;
  for (const p of parts) {
    if (!/^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(p)) return null;
    sum += Math.round(parseFloat(p) * 100);
  }
  return Number.isSafeInteger(sum) ? sum : null;
}
export const toInput = (p?: number) => (p === undefined ? '' : String(p / 100));
export function inr(p: number, dec = true) {
  const whole = !dec || p % 100 === 0;
  const s = (Math.abs(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
  return (p < 0 && s !== '0' ? '−' : '') + '₹' + s;
}
export function short(p: number) {
  const r = Math.abs(p) / 100, sign = p < 0 ? '−' : '';
  const f = (n: number) => String(Math.round(n * 10) / 10);
  if (r >= 1e7) return `${sign}₹${f(r / 1e7)}CR`;
  if (r >= 1e5) return `${sign}₹${f(r / 1e5)}L`;
  if (r >= 1e3) return `${sign}₹${f(r / 1e3)}K`;
  return `${sign}₹${Math.round(r)}`;
}

const pad = (n: number) => String(n).padStart(2, '0');
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const ymOf = (d: string) => d.slice(0, 7);
export const addMonths = (ym: string, n: number) => {
  const i = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n;
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
};
export const monthsBetween = (a: string, b: string) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7);
export const daysIn = (ym: string) => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
/** Day 0, or a day the month does not have, means its last day. */
export const dayIn = (ym: string, day: number) => `${ym}-${pad(day === 0 ? daysIn(ym) : Math.min(day, daysIn(ym)))}`;
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const showDate = (d: string) => `${d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
export const dayMon = (d: string) => `${d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`;
export const showMonth = (ym: string) => `${MON[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const monShort = (ym: string) => MON[+ym.slice(5, 7) - 1];
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export interface Range { from: string; to: string }
/** Financial year, April to March. */
export const fyRange = (offset = 0): Range => { const t = today(), y = +t.slice(0, 4) - (+t.slice(5, 7) < 4 ? 1 : 0) + offset; return { from: `${y}-04-01`, to: `${y + 1}-03-31` }; };
export const monthRange = (ym: string): Range => ({ from: `${ym}-01`, to: dayIn(ym, 0) });
