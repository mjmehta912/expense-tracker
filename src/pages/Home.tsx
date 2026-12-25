import { useState } from 'react';
import { useNav } from '../App';
import { accWho, useBook, whoName } from '../lib/store';
import { alerts } from '../lib/garage';
import type { For } from '../lib/types';
import { addMonths, dayMon, daysBetween, fyRange, inr, monthRange, showDate, today, ymOf, type Range } from '../lib/format';
import { balance, between, cardState, catKey, catName, flow, isOurs, monthSum, openDues, ours, spendBy, sum, totals, type Due } from '../lib/ledger';
import { AccountForm, fromDue, typeLabel } from '../forms';
import { FlowChart, Icon, Meter, Money, RangePicker, sortAcc } from '../ui';
import { TxnRow } from './Entries';

export function DueRow({ d }: { d: Due }) {
  const { book, put, say } = useBook(); const { add } = useNav(); const n = daysBetween(today(), d.date);
  const { r } = d, late = !d.txn && !d.skipped && n < 0;
  const skip = (v?: boolean) => put(['recurring', r.id, 'skips', d.ym], v);
  return (
    <li className="line">
      <time>{dayMon(d.date)}</time>
      <div className="grow"><b>{r.name}</b><small className={late ? 'late' : ''}>{d.txn ? `DONE ${dayMon(d.txn.date)} · ${book.accounts[(d.txn.from ?? d.txn.to)!]?.name ?? ''}` : d.skipped ? 'SKIPPED' : late ? `${-n} DAY${n === -1 ? '' : 'S'} LATE` : n === 0 ? 'TODAY' : `IN ${n} DAY${n === 1 ? '' : 'S'}`}</small></div>
      <Money p={r.type === 'INCOME' ? d.amount : -d.amount} sign />
      {!d.txn && !d.skipped && <span className="pair"><button className="btn small" onClick={() => add(fromDue(d))}>{r.type === 'INCOME' ? 'RECEIVED' : 'PAID'}</button><button className="link" onClick={() => { skip(true); say('SKIPPED FOR THIS MONTH', () => skip()); }}>SKIP</button></span>}
      {d.skipped && <button className="link" onClick={() => skip()}>UNDO SKIP</button>}
      {d.txn && <span className="done"><Icon n="check" /></span>}
    </li>
  );
}

const saved = (): Range => {
  try { const r = JSON.parse(localStorage.getItem('period') ?? ''); if (r.from && r.to && r.from <= r.to) return r; } catch { /* first visit */ }
  return fyRange();
};
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

export function Home() {
  const { book, txns: every } = useBook(); const { go, add } = useNav(); const now = today(), txns = ours(book, every);
  const [r, setR] = useState(saved); const [form, setForm] = useState(false);
  const pick = (v: Range) => { setR(v); localStorage.setItem('period', JSON.stringify(v)); };
  const list = sortAcc(book).filter(a => !a.family);
  if (!list.length) return <><header className="page-head"><h1>DASHBOARD</h1></header>
    <section className="panel first"><h2>ADD YOUR FIRST ACCOUNT</h2><p className="help">A BANK ACCOUNT, CASH, CREDIT CARD, STOCKS, MUTUAL FUND OR LOAN. USE YOUR OWN NAMES, AND CHANGE OR DELETE ANY OF THEM LATER.</p><button className="btn primary" onClick={() => setForm(true)}><Icon n="plus" />ADD ACCOUNT</button></section>
    {form && <AccountForm onClose={() => setForm(false)} />}</>;
  const tot = totals(book, txns, now), gain = tot.invest - tot.put, mine = between(txns, r.from, r.to), c = sum(mine, book), net = c.income - c.spent;
  const flows = list.map(a => ({ a, f: flow(a, txns, r.from, r.to), worth: balance(a, txns, now) })).filter(x => !x.a.closed || x.f.opening || x.f.closing || x.f.incoming || x.f.outgoing);
  const T = flows.reduce((s, x) => ({ opening: s.opening + x.f.opening, incoming: s.incoming + x.f.incoming, outgoing: s.outgoing + x.f.outgoing, closing: s.closing + x.f.closing, worth: s.worth + x.worth }), { opening: 0, incoming: 0, outgoing: 0, closing: 0, worth: 0 });
  const cats = spendBy(mine, catKey), max = cats[0]?.[1] ?? 0, people = spendBy(mine, t => t.who), via = spendBy(mine, t => t.from);
  const chart = Array.from({ length: 12 }, (_, i) => addMonths(ymOf(r.from), i)).map(k => ({ ym: k, ...monthSum(txns, k, book) }));
  const dues = openDues(now, book, every).filter(d => isOurs(book, d.r) && daysBetween(now, d.date) <= 15);
  const cards = list.filter(a => a.kind === 'CARD' && !a.closed).map(a => ({ a, s: cardState(a, txns, now) })).filter(x => x.s.billed > 0);
  const garage = alerts(book, now);
  const limit = book.budgets.ALL, month = monthSum(txns, ymOf(now), book).spent;
  return (
    <>
      <header className="page-head"><h1>DASHBOARD</h1><button className="btn small" onClick={() => setForm(true)}><Icon n="plus" />ADD ACCOUNT</button></header>
      <section className="worth">
        <div className="lead"><span>TOTAL NET WORTH TODAY</span><strong className="num">{inr(tot.net, false)}</strong></div>
        <a className="big" href="#accounts"><span>TOTAL ASSETS</span><b className="num">{inr(tot.assets, false)}</b></a>
        <a className="big" href="#accounts"><span>TOTAL LIABILITIES</span><b className="num">{inr(tot.debts, false)}</b></a>
      </section>
      <section className="worth">
        <a href="#accounts"><span>BANK + CASH</span><b className="num">{inr(tot.bank, false)}</b></a>
        {list.some(a => a.min && !a.closed) && <a href="#accounts"><span>USABLE</span><b className="num">{inr(tot.free, false)}</b></a>}
        {(tot.put !== 0 || tot.invest !== 0) && <><a href="#accounts"><span>INVESTED</span><b className="num">{inr(tot.put, false)}</b></a>
          <a href="#invest"><span>INVESTMENTS NOW</span><b className="num">{inr(tot.invest, false)}</b></a>
          <a href="#accounts"><span>{gain < 0 ? 'LOSS' : 'GAIN'}</span><b className={'num' + (gain > 0 ? ' in' : gain < 0 ? ' late' : '')}>{inr(Math.abs(gain), false)}{tot.put > 0 && ` (${pct(gain / tot.put)})`}</b></a></>}
        {tot.cards !== 0 && <a href="#accounts"><span>CARDS OWED</span><b className="num">{inr(tot.cards, false)}</b></a>}
        {tot.loans !== 0 && <a href="#accounts"><span>LOANS OWED</span><b className="num">{inr(tot.loans, false)}</b></a>}
      </section>
      <RangePicker r={r} set={pick} />
      <div className="grid2">
        <section className="panel"><h2>CASH FLOW IN THIS PERIOD</h2>
          <dl className="sum"><div><dt>INCOME</dt><dd><Money p={c.income} dec={false} /></dd></div><div><dt>EXPENSES</dt><dd><Money p={c.spent} dec={false} /></dd></div>
            <div><dt>NET SAVINGS</dt><dd><Money p={net} dec={false} /></dd></div>
            <div className="last"><dt>SAVINGS RATE</dt><dd>{c.income > 0 ? pct(net / c.income) : '–'}</dd></div></dl>
          {limit && <div className="limit"><p className="help">THIS MONTH {inr(month, false)} OF {inr(limit, false)} LIMIT</p><Meter part={month} whole={limit} label="SPENT THIS MONTH AGAINST LIMIT" /></div>}
          <p className="help">TRANSFERS BETWEEN YOUR ACCOUNTS ARE LEFT OUT.</p></section>
        <section className="panel"><h2>MONTH BY MONTH</h2><FlowChart data={chart} onPick={m => { const x = monthRange(m); go(`entries?from=${x.from}&to=${x.to}`); }} /></section>
        <section className="panel"><h2>WHERE THE MONEY WENT</h2>
          {!cats.length ? <p className="empty">NOTHING SPENT IN THIS PERIOD. <button className="link" onClick={() => add()}>ADD AN ENTRY</button></p> :
            <ul className="bars">{cats.map(([k, v]) => <li key={k}><button onClick={() => go(`entries?from=${r.from}&to=${r.to}&cat=${k || 'NONE'}`)}><span>{catName(book, k)}</span><span className="num">{inr(v, false)} <small>{Math.round((v / c.spent) * 100)}%</small></span><i className="track"><i style={{ width: `${(v / max) * 100}%` }} /></i></button></li>)}</ul>}</section>
        <section className="panel"><h2>TO PAY AND RECEIVE</h2>
          {cards.length + dues.length === 0 ? <p className="empty">NOTHING DUE IN THE NEXT 15 DAYS. <a className="link" href="#monthly">ADD BILLS, EMIS AND SALARIES</a></p> : <ul className="lines">
            {cards.map(({ a, s }) => <li className="line" key={a.id}><time>{dayMon(s.due)}</time><div className="grow"><b>{a.name} BILL</b><small className={s.due < now ? 'late' : ''}>{s.due < now ? 'PAST DUE' : `STATEMENT ${dayMon(s.stmt)}`}</small></div><Money p={-s.billed} /><button className="btn small" onClick={() => add({ type: 'TRANSFER', to: a.id, amount: s.billed, who: a.owner })}>PAY</button></li>)}
            {dues.map(d => <DueRow key={d.r.id + d.ym} d={d} />)}</ul>}</section>
        {garage.length > 0 && <section className="panel span"><h2>GARAGE</h2><ul className="lines">{garage.map(a => <li key={a.v.id + a.what}><a className="line" href={`#garage?id=${a.v.id}`}><div className="grow"><b>{a.v.name} · {a.what}</b><small className={a.late ? 'late' : ''}>{a.note}</small></div><Icon n="right" /></a></li>)}</ul></section>}
        <section className="panel span"><h2>OPENING & CLOSING BY ACCOUNT</h2><p className="help">{showDate(r.from)} TO {showDate(r.to)}</p>
          <div className="scroll" tabIndex={0}><table className="stack"><thead><tr><th scope="col">ACCOUNT</th>{['OPENING', 'INCOMING', 'OUTGOING', 'CLOSING', 'WORTH NOW'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
            <tbody>{flows.map(({ a, f, worth }) => <tr key={a.id}><th scope="row"><a href={`#accounts?id=${a.id}`}>{a.name}</a><small>{typeLabel(a)} · {accWho(book, a)}</small></th><td data-l="OPENING">{inr(f.opening, false)}</td><td data-l="INCOMING">{inr(f.incoming, false)}</td><td data-l="OUTGOING">{inr(f.outgoing, false)}</td><td data-l="CLOSING">{inr(f.closing, false)}</td><td data-l="WORTH NOW">{inr(worth, false)}</td></tr>)}
              <tr className="tot"><th scope="row">TOTAL</th><td data-l="OPENING">{inr(T.opening, false)}</td><td data-l="INCOMING">{inr(T.incoming, false)}</td><td data-l="OUTGOING">{inr(T.outgoing, false)}</td><td data-l="CLOSING">{inr(T.closing, false)}</td><td data-l="WORTH NOW">{inr(T.worth, false)}</td></tr></tbody></table></div>
          <p className="help">INVESTMENTS SHOW THE AMOUNT INVESTED IN OPENING AND CLOSING. CARDS AND LOANS ARE NEGATIVE BECAUSE YOU OWE THEM.</p></section>
        <section className="panel"><h2>LATEST ENTRIES</h2>
          {!txns.length ? <p className="empty">NO ENTRIES YET. <button className="link" onClick={() => add()}>MAKE THE FIRST ONE</button></p> : <><ul className="lines">{txns.slice(0, 7).map(t => <TxnRow key={t.id} t={t} dated />)}</ul><a className="link" href="#entries">SEE ALL ENTRIES</a></>}</section>
        {cats.length > 0 && <section className="panel"><h2>SPENT FOR</h2><ul className="split">{people.map(([w, v]) => <li key={w}><span>{whoName(book, w as For)}</span><Money p={v} dec={false} /></li>)}</ul>
          <h2>PAID FROM</h2><ul className="split">{via.map(([a, v]) => <li key={a}><span>{book.accounts[a]?.name ?? 'DELETED ACCOUNT'}</span><Money p={v} dec={false} /></li>)}</ul></section>}
      </div>
      {form && <AccountForm onClose={() => setForm(false)} />}
    </>
  );
}
