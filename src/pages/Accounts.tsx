import { useState } from 'react';
import { useNav } from '../App';
import { accWho, useBook } from '../lib/store';
import type { Account } from '../lib/types';
import { dayMon, inr, showMonth, today } from '../lib/format';
import { balance, cardState, delta, emisLeft, fundsOf, held, usable } from '../lib/ledger';
import { AccountForm, ActualForm, typeLabel } from '../forms';
import { Icon, KIND_NAME, Meter, Money, sortAcc } from '../ui';
import { FundPanel } from '../funds';
import { TxnRow } from './Entries';

export function Accounts() {
  const { book, txns } = useBook(); const { q, go, add } = useNav(); const now = today();
  const [form, setForm] = useState<{ acc?: Account } | null>(null); const [actual, setActual] = useState<Account | null>(null); const [cap, setCap] = useState(100);
  const list = sortAcc(book), sel = book.accounts[q.get('id') ?? ''];
  const modals = <>{form && <AccountForm {...form} onClose={() => setForm(null)} onDeleted={() => go('accounts')} />}{actual && <ActualForm acc={actual} onClose={() => setActual(null)} />}</>;
  const facts = (a: Account) => {
    const b = balance(a, txns, now);
    if (a.kind === 'CARD') { const s = cardState(a, txns, now); return { b: s.owed, tag: 'OWED', note: !s.due ? 'ADD BILL DATES' : s.billed > 0 ? `BILL ${inr(s.billed)} DUE ${dayMon(s.due)}` : 'NO BILL DUE', late: s.billed > 0 && s.due < now, more: [s.due && `NEW SPENDS ${inr(s.unbilled)}`, s.left !== undefined && `${inr(s.left, false)} LIMIT LEFT`].filter(Boolean).join(' · '), s }; }
    if (a.kind === 'LOAN') { const e = emisLeft(a.id, book, txns); return { b: -b, tag: 'OWED', note: [e && (e.left ? `${e.left} ${e.left === 1 ? 'EMI' : 'EMIS'} LEFT, LAST IN ${showMonth(e.end)}` : 'ALL EMIS PAID'), `${a.rate ?? 0}% INTEREST`].filter(Boolean).join(' · '), more: a.opening < 0 ? `${Math.max(0, Math.round((1 - b / a.opening) * 100))}% REPAID` : '' }; }
    if (a.kind === 'INVEST') { const { cost: c, booked } = held(a, txns, now), g = b - c, fs = fundsOf(a); return { b, tag: 'VALUE', note: `INVESTED ${inr(c, false)}${fs.length ? ` · ${fs.length} ${a.sub === 'STOCKS' ? 'SHARE' : 'FUND'}${fs.length === 1 ? '' : 'S'}` : ''}`, more: `${g < 0 ? 'LOSS' : 'GAIN'} ${inr(Math.abs(g), false)}${c > 0 ? ` (${((g / c) * 100).toFixed(1)}%)` : ''}${booked ? ` · ${booked < 0 ? 'LOSS' : 'PROFIT'} BOOKED ${inr(Math.abs(booked), false)}` : ''}` }; }
    if (a.kind === 'BANK' && a.min && b >= 0) { const u = usable(a, txns, now); return { b, tag: 'BALANCE', note: u < 0 ? `${inr(-u)} BELOW THE MINIMUM BALANCE` : `USABLE ${inr(u)}`, late: u < 0, more: `MINIMUM BALANCE ${inr(a.min)}` }; }
    return { b, tag: 'BALANCE', note: b < 0 ? 'BELOW ZERO: CHECK FOR A MISSING ENTRY' : '', late: b < 0, more: '' };
  };
  if (sel) {
    const f = facts(sel), listed = fundsOf(sel).length > 0; let run = balance(sel, txns);
    const rows = txns.filter(t => t.from === sel.id || t.to === sel.id).map(t => { const bal = t.date >= sel.openingDate && !listed ? run : undefined; if (bal !== undefined) run -= delta(t, sel.id); return { t, bal }; });
    return (
      <>
        <header className="page-head"><h1><button className="iconbtn" aria-label="BACK TO ACCOUNTS" onClick={() => go('accounts')}><Icon n="left" /></button>{sel.name}{sel.family && ` · ${sel.family}`}</h1>
          <div className="row"><button className="btn small" onClick={() => add(sel.kind === 'LOAN' ? { type: 'EMI', to: sel.id, who: sel.owner } : { type: 'EXPENSE', from: sel.id })}><Icon n="plus" />ENTRY</button>{!listed && <button className="btn small" onClick={() => setActual(sel)}>{sel.kind === 'INVEST' ? 'UPDATE VALUE' : 'SET ACTUAL BALANCE'}</button>}<button className="btn small" onClick={() => setForm({ acc: sel })}>EDIT OR DELETE</button></div></header>
        <section className="panel acc-top"><div><span>{f.tag}</span><strong className="num">{inr(f.b)}</strong><small className={f.late ? 'late' : ''}>{f.note}</small><small>{f.more}</small></div>
          {sel.kind === 'CARD' && f.b > 0 && <button className="btn primary" onClick={() => add({ type: 'TRANSFER', to: sel.id, amount: f.s!.billed || f.b, who: sel.owner })}>PAY CARD BILL</button>}
          {sel.kind === 'INVEST' && <div className="row"><button className="btn primary" onClick={() => add({ type: 'TRANSFER', to: sel.id, who: sel.owner })}>INVEST MORE</button>{listed && <button className="btn" onClick={() => add({ type: 'TRANSFER', from: sel.id, who: sel.owner })}>SELL</button>}</div>}
          {sel.kind === 'LOAN' && <button className="btn primary" onClick={() => add({ type: 'EMI', to: sel.id, who: sel.owner })}>PAY EMI</button>}</section>
        {(sel.sub === 'MUTUAL FUND' || sel.sub === 'STOCKS' || listed) && <FundPanel acc={sel} />}
        <section className="panel"><h2>STATEMENT</h2><ul className="lines">{rows.slice(0, cap).map(({ t, bal }) => <TxnRow key={t.id} t={t} dated acc={sel.id} bal={bal} />)}
          {rows.length <= cap && !listed && <li className="line"><time>{sel.openingDate ? dayMon(sel.openingDate) : ''}</time><div className="grow"><b>STARTING BALANCE</b></div><Money p={sel.opening} /></li>}</ul>{rows.length > cap && <button className="btn" onClick={() => setCap(cap + 200)}>SHOW MORE</button>}</section>
        {modals}
      </>
    );
  }
  const families = [...new Set(list.flatMap(a => (!a.closed && a.family) || []))].sort();
  const group = (k: Account['kind'], family?: string) => { const l = list.filter(a => a.kind === k && !a.closed && a.family === family); if (!l.length) return null; const fs = l.map(a => ({ a, f: facts(a) })); return (
    <section key={k} className="acc-group"><h2>{KIND_NAME[k]}<Money p={fs.reduce((s, x) => s + x.f.b, 0)} /></h2><div className="acc-grid">{fs.map(({ a, f }) => (
      <article key={a.id} className="acc"><a className="acc-main" href={`#accounts?id=${a.id}`}><span className="acc-name">{a.name}</span><span className="own">{k === 'INVEST' ? `${typeLabel(a)} · ` : ''}{accWho(book, a)}</span><strong className="num">{inr(f.b)}</strong>
        {f.s && a.limit ? <Meter part={f.s.owed} whole={a.limit} label="LIMIT USED" /> : null}<small className={f.late ? 'late' : ''}>{f.note}</small><small>{f.more}</small></a><div className="acc-acts"><button className="link" onClick={() => add(k === 'LOAN' ? { type: 'EMI', to: a.id, who: a.owner } : { type: 'EXPENSE', from: a.id })}>+ ENTRY</button><button className="link" onClick={() => setForm({ acc: a })}>{k === 'INVEST' && !fundsOf(a).length ? 'EDIT / UPDATE VALUE' : 'EDIT'}</button></div></article>))}</div></section>); };
  const closed = list.filter(a => a.closed);
  return <><header className="page-head"><h1>ACCOUNTS</h1><button className="btn" onClick={() => setForm({})}><Icon n="plus" />ADD ACCOUNT</button></header>
    {list.length === 0 && <section className="panel"><p className="empty">NO ACCOUNTS YET. ADD A BANK ACCOUNT, CASH, CREDIT CARD, STOCKS, MUTUAL FUND OR LOAN.</p></section>}
    {(['BANK', 'CASH', 'CARD', 'INVEST', 'LOAN'] as const).map(k => group(k))}
    {families.map(f => <section key={f} className="family"><header><h2>{f}</h2><p className="help">NOT IN YOUR NET WORTH. <a className="link" href={`#invest?of=${encodeURIComponent(f)}`}>SEE INVESTMENTS</a></p></header>{(['BANK', 'CASH', 'CARD', 'INVEST', 'LOAN'] as const).map(k => group(k, f))}</section>)}
    {closed.length > 0 && <p className="help">CLOSED: {closed.map(a => <a key={a.id} className="link" href={`#accounts?id=${a.id}`}>{a.name}</a>)}</p>}{modals}</>;
}
