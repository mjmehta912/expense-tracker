import { useEffect, useState } from 'react';
import { useNav } from '../App';
import { useBook, whoName } from '../lib/store';
import type { Book, Txn } from '../lib/types';
import { clean, dayMon, inr, showDate, showMonth, today, ymOf } from '../lib/format';
import { delta, isSpend } from '../lib/ledger';
import { AccountSelect, Field, Money, MonthNav } from '../ui';

const LABEL = { EXPENSE: 'SPENT', INCOME: 'RECEIVED', TRANSFER: 'MOVED', EMI: 'LOAN EMI', ADJUST: 'CORRECTION' };
export function describe(t: Txn, book: Book) {
  const n = (id?: string) => (id ? book.accounts[id]?.name ?? 'DELETED ACCOUNT' : '');
  const kind = t.to ? book.accounts[t.to]?.kind : undefined;
  const title = t.payee || (t.type === 'TRANSFER' ? (kind === 'CARD' ? 'CARD BILL PAID' : kind === 'INVEST' ? 'INVESTED' : 'MOVED') : t.type === 'EMI' ? n(t.to) : t.type === 'ADJUST' ? t.note ?? 'CORRECTION' : book.categories[t.cat ?? '']?.name ?? '');
  const cat = t.type === 'EMI' ? 'LOAN EMI' : book.categories[t.cat ?? '']?.name;
  const path = t.from && t.to ? `${n(t.from)} → ${n(t.to)}` : n(t.from ?? t.to);
  return { title, cat, path };
}
export function TxnRow({ t, dated, acc, bal }: { t: Txn; dated?: boolean; acc?: string; bal?: number }) {
  const { book } = useBook(); const { edit } = useNav(); const d = describe(t, book);
  const v = acc ? delta(t, acc) : isSpend(t) ? -t.amount : t.amount, neutral = !acc && t.type === 'TRANSFER';
  return <li><button className="line" onClick={() => edit(t)}>
    {dated && <time>{dayMon(t.date)}</time>}
    <div className="grow"><b>{d.title}</b><small>{[d.cat !== d.title && d.cat, d.path, t.who !== 'BOTH' && whoName(book, t.who), t.note !== d.title && t.note].filter(Boolean).join(' · ')}</small></div>
    <span className="right"><Money p={v} sign={!neutral} />{bal !== undefined && <small className="num">{inr(bal)}</small>}</span>
  </button></li>;
}

export function csv(name: string, rows: (string | number)[][]) {
  // A leading = + - @ in text would run as a formula in Excel, so it is quoted off.
  const cell = (c: string | number) => (typeof c === 'number' ? String(c) : `"${(/^[=+\-@\t]/.test(c) ? "'" + c : c).replace(/"/g, '""')}"`);
  save(name, '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv');
}
export function save(name: string, text: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const txnCsv = (name: string, list: Txn[], book: Book) => csv(name, [['DATE', 'TYPE', 'AMOUNT', 'CATEGORY', 'FROM ACCOUNT', 'TO ACCOUNT', 'PAYEE', 'WHOSE', 'COUNTS FOR MONTH', 'NOTE'],
  ...list.map(t => [t.date, LABEL[t.type], t.amount / 100, describe(t, book).cat ?? '', book.accounts[t.from ?? '']?.name ?? '', book.accounts[t.to ?? '']?.name ?? '', t.payee ?? '', whoName(book, t.who), t.period, t.note ?? ''])]);

export function Entries() {
  const { book, txns } = useBook(); const { q, add } = useNav();
  const [ym, setYm] = useState(q.get('m') ?? ymOf(today())); const [all, setAll] = useState(false);
  const [text, setText] = useState(''); const [type, setType] = useState(''); const [acc, setAcc] = useState(''); const [cat, setCat] = useState(q.get('cat') ?? ''); const [who, setWho] = useState('');
  useEffect(() => { if (q.has('m')) { setYm(q.get('m')!); setCat(q.get('cat') ?? ''); setAll(false); } }, [q]);
  const [cap, setCap] = useState(200);
  const s = clean(text);
  // Category drill-down follows the month an entry counts for; the plain list follows its date.
  const list = txns.filter(t => (all || (cat ? t.period : ymOf(t.date)) === ym) && (!type || t.type === type) && (!acc || t.from === acc || t.to === acc) && (!cat || (cat === 'NONE' ? !t.cat && isSpend(t) : t.cat === cat)) && (!who || t.who === who)
    && (!s || [t.payee, t.note, book.categories[t.cat ?? '']?.name, book.accounts[t.from ?? '']?.name, book.accounts[t.to ?? '']?.name, String(t.amount / 100)].some(x => x?.includes(s))));
  const inn = list.reduce((a, t) => a + (t.type === 'INCOME' ? t.amount : 0), 0), out = list.reduce((a, t) => a + (isSpend(t) ? t.amount : 0), 0);
  const days = Object.entries(list.slice(0, cap).reduce<Record<string, Txn[]>>((o, t) => { (o[t.date] ??= []).push(t); return o; }, {}));
  const filtered = text || type || acc || cat || who;
  return (
    <>
      <header className="page-head"><h1>ENTRIES</h1>{all ? <button className="btn small" onClick={() => setAll(false)}>SHOW ONE MONTH</button> : <div className="row"><MonthNav ym={ym} set={setYm} /><button className="btn small" onClick={() => setAll(true)}>ALL MONTHS</button></div>}</header>
      <div className="filters">
        <Field label="SEARCH"><input type="search" value={text} onChange={e => setText(e.target.value)} placeholder="SHOP, NOTE OR AMOUNT" /></Field>
        <Field label="TYPE"><select value={type} onChange={e => setType(e.target.value)}><option value="">ALL</option>{Object.entries(LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="ACCOUNT"><AccountSelect book={book} value={acc} onChange={setAcc} required={false} empty="ALL" /></Field>
        <Field label="CATEGORY"><select value={cat} onChange={e => setCat(e.target.value)}><option value="">ALL</option>{Object.values(book.categories).sort((a, b) => a.name.localeCompare(b.name)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}{cat === 'NONE' && <option value="NONE">NO CATEGORY</option>}</select></Field>
        <Field label="WHOSE"><select value={who} onChange={e => setWho(e.target.value)}><option value="">ALL</option><option value="p1">{book.people.p1.name}</option><option value="p2">{book.people.p2.name}</option><option value="BOTH">BOTH</option></select></Field>
      </div>
      <section className="panel">
        <div className="row"><p className="help">{list.length} {list.length === 1 ? 'ENTRY' : 'ENTRIES'} · IN {inr(inn)} · SPENT {inr(out)}</p>{list.length > 0 && <button className="link" onClick={() => txnCsv(`ENTRIES-${all ? 'ALL' : ym}.csv`, list, book)}>DOWNLOAD FOR EXCEL</button>}</div>
        {list.length === 0 && <p className="empty">{filtered ? 'NOTHING MATCHES THESE FILTERS. ' : `NO ENTRIES IN ${showMonth(ym)}. `}{filtered ? <button className="link" onClick={() => { setText(''); setType(''); setAcc(''); setCat(''); setWho(''); }}>CLEAR FILTERS</button> : <button className="link" onClick={() => add()}>ADD ONE</button>}</p>}
        {days.map(([d, ts]) => <div key={d} className="day"><h3>{showDate(d)}</h3><ul className="lines">{ts.map(t => <TxnRow key={t.id} t={t} />)}</ul></div>)}
        {list.length > cap && <button className="btn" onClick={() => setCap(cap + 300)}>SHOW MORE</button>}
      </section>
    </>
  );
}
