import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Account, Book } from './lib/types';
import { accWho } from './lib/store';
import { inr, short, showMonth, addMonths, monShort, fyRange, monthRange, today, ymOf, type Range } from './lib/format';

const PATHS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z', list: 'M4 6h16M4 12h16M4 18h10', wallet: 'M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2zM3 7l12-4v4M16 13.5h2',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', target: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z',
  chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3', trend: 'M3 17l6-6 4 4 8-8M15 7h6v6', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', plus: 'M12 5v14M5 12h14',
  car: 'M4 17v-5l2.5-6h11L20 12v5zM4 12h16M7 17v3M17 17v3',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5L19 7',
};
export const Icon = ({ n }: { n: string }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[n]} /></svg>;

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }}>
      <header className="dlg-head"><h2>{title}</h2><button type="button" className="iconbtn" aria-label="CLOSE" onClick={onClose}><Icon n="close" /></button></header>
      {children}
    </dialog>
  );
}
export const Field = ({ label, hint, wide, children }: { label: string; hint?: ReactNode; wide?: boolean; children: ReactNode }) =>
  <label className={'field' + (wide ? ' wide' : '')}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;

export function Seg<T extends string>({ value, options, onChange, label, wrap }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string; wrap?: boolean }) {
  return <div className={wrap ? 'seg wrap' : 'seg'} role="group" aria-label={label}>{options.map(([v, l]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
export const MonthNav = ({ ym, set }: { ym: string; set: (s: string) => void }) => (
  <div className="monthnav">
    <button className="iconbtn" aria-label="PREVIOUS MONTH" onClick={() => set(addMonths(ym, -1))}><Icon n="left" /></button>
    <strong>{showMonth(ym)}</strong>
    <button className="iconbtn" aria-label="NEXT MONTH" onClick={() => set(addMonths(ym, 1))}><Icon n="right" /></button>
  </div>
);
export function RangePicker({ r, set }: { r: Range; set: (r: Range) => void }) {
  const m = ymOf(today()), presets: [string, Range][] = [['THIS MONTH', monthRange(m)], ['LAST MONTH', monthRange(addMonths(m, -1))], ['THIS FY', fyRange()], ['LAST FY', fyRange(-1)]];
  const move = (p: Partial<Range>) => { const n = { ...r, ...p }; if (!n.from || !n.to) return; set(n.from <= n.to ? n : p.from ? { from: n.from, to: n.from } : { from: n.to, to: n.to }); };
  return <div className="range"><Field label="PERIOD FROM"><input type="date" value={r.from} onChange={e => move({ from: e.target.value })} /></Field><Field label="PERIOD TO"><input type="date" value={r.to} onChange={e => move({ to: e.target.value })} /></Field>
    <div className="chips">{presets.map(([l, p]) => <button key={l} className="chip" aria-pressed={p.from === r.from && p.to === r.to} onClick={() => set(p)}>{l}</button>)}</div></div>;
}
export const Money = ({ p, sign, dec = true }: { p: number; sign?: boolean; dec?: boolean }) =>
  <span className={'num' + (sign && p > 0 ? ' in' : '')}>{sign && p > 0 ? '+' : ''}{inr(p, dec)}</span>;

export const KIND_NAME = { BANK: 'BANK ACCOUNTS', CASH: 'CASH', CARD: 'CREDIT CARDS', INVEST: 'INVESTMENTS', LOAN: 'LOANS' } as const;
export const sortAcc = (b: Book) => Object.values(b.accounts).sort((x, y) => x.order - y.order || x.name.localeCompare(y.name));
export function AccountSelect({ book, value, onChange, kinds, required = true, empty = 'CHOOSE ACCOUNT' }: { book: Book; value?: string; onChange: (v: string) => void; kinds?: Account['kind'][]; required?: boolean; empty?: string }) {
  const list = sortAcc(book).filter(a => (!a.closed || a.id === value) && (!kinds || kinds.includes(a.kind)));
  const groups = (Object.keys(KIND_NAME) as Account['kind'][]).filter(k => list.some(a => a.kind === k));
  return (
    <select value={value ?? ''} required={required} onChange={e => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {groups.map(k => <optgroup key={k} label={KIND_NAME[k]}>{list.filter(a => a.kind === k).map(a => <option key={a.id} value={a.id}>{a.name} · {accWho(book, a)}</option>)}</optgroup>)}
    </select>
  );
}
export const Meter = ({ part, whole, label }: { part: number; whole: number; label: string }) => {
  const f = whole > 0 ? part / whole : 0;
  return <div className={'meter' + (f > 1 ? ' over' : f > 0.85 ? ' near' : '')} role="img" aria-label={label}><i style={{ width: `${Math.max(0, Math.min(1, f)) * 100}%` }} /></div>;
};

/** Money in beside money out, month by month. */
export function FlowChart({ data, onPick }: { data: { ym: string; income: number; spent: number }[]; onPick: (ym: string) => void }) {
  const [hot, setHot] = useState<number | null>(null);
  const W = 560, H = 190, L = 46, B = 24, T = 10;
  const raw = Math.max(1, ...data.flatMap(d => [d.income, d.spent]));
  const mag = 10 ** Math.floor(Math.log10(raw)), top = [1, 2, 3, 4, 5, 6, 8, 10].map(n => n * mag).find(n => n >= raw)!;
  const y = (v: number) => T + (H - T - B) * (1 - Math.max(0, v) / top), slot = (W - L) / data.length, bw = Math.min(20, slot / 3.4);
  const bar = (x: number, v: number, c: string) => {
    const h = y(0) - y(v), r = Math.min(4, h);
    return v > 0 ? <path className={c} d={`M${x} ${y(0)}V${y(v) + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z`} /> : null;
  };
  return (
    <div className="flow">
      <div className="legend"><span><i className="k-in" />MONEY IN</span><span><i className="k-out" />SPENT</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="MONEY IN AND SPENT BY MONTH" onMouseLeave={() => setHot(null)}>
        {[0, .5, 1].map(f => <g key={f}><line className="grid" x1={L} x2={W} y1={y(top * f)} y2={y(top * f)} /><text x={L - 8} y={y(top * f) + 4} textAnchor="end">{short(top * f)}</text></g>)}
        {data.map((d, i) => {
          const cx = L + slot * (i + .5);
          return <g key={d.ym} className="slot" onMouseEnter={() => setHot(i)} onClick={() => onPick(d.ym)}>
            <rect x={L + slot * i} y={0} width={slot} height={H} className={hot === i ? 'hit on' : 'hit'} />
            {bar(cx - bw - 1, d.income, 'c-in')}{bar(cx + 1, d.spent, 'c-out')}
            <text x={cx} y={H - 6} textAnchor="middle">{monShort(d.ym)}</text>
          </g>;
        })}
      </svg>
      {hot !== null && <div className="tip" style={{ left: `${Math.min(80, Math.max(20, ((L + slot * (hot + .5)) / W) * 100))}%` }}>
        <b>{showMonth(data[hot].ym)}</b><span>IN {inr(data[hot].income, false)}</span><span>SPENT {inr(data[hot].spent, false)}</span><span>LEFT {inr(data[hot].income - data[hot].spent, false)}</span>
      </div>}
    </div>
  );
}
