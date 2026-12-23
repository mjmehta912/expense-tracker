import { useState } from 'react';
import { useNav } from '../App';
import { useBook, whoName } from '../lib/store';
import type { Who } from '../lib/types';
import { addMonths, dayMon, daysBetween, inr, showMonth, today, ymOf } from '../lib/format';
import { cardState, duesFor, monthSum, openDues, spendBy, totals, type Due } from '../lib/ledger';
import { fromDue } from '../forms';
import { FlowChart, Icon, Meter, Money, MonthNav, sortAcc } from '../ui';
import { TxnRow } from './Entries';

export function DueRow({ d }: { d: Due }) {
  const { book, put, say } = useBook(); const { add } = useNav(); const n = daysBetween(today(), d.date);
  const { r } = d, late = !d.txn && !d.skipped && n < 0;
  const skip = (v?: boolean) => put(['recurring', r.id, 'skips', d.ym], v);
  return (
    <li className="line">
      <time>{dayMon(d.date)}</time>
      <div className="grow"><b>{r.name}</b><small className={late ? 'late' : ''}>{d.txn ? `DONE ${dayMon(d.txn.date)} · ${book.accounts[(d.txn.from ?? d.txn.to)!]?.name ?? ''}` : d.skipped ? 'SKIPPED' : late ? `${-n} DAY${n === -1 ? '' : 'S'} LATE` : n === 0 ? 'TODAY' : `IN ${n} DAY${n === 1 ? '' : 'S'}`}</small></div>
      <Money p={r.type === 'INCOME' ? (d.txn?.amount ?? r.amount) : -(d.txn?.amount ?? r.amount)} sign />
      {!d.txn && !d.skipped && <span className="pair"><button className="btn small" onClick={() => add(fromDue(d))}>{r.type === 'INCOME' ? 'RECEIVED' : 'PAID'}</button><button className="link" onClick={() => { skip(true); say('SKIPPED FOR THIS MONTH', () => skip()); }}>SKIP</button></span>}
      {d.skipped && <button className="link" onClick={() => skip()}>UNDO SKIP</button>}
      {d.txn && <span className="done"><Icon n="check" /></span>}
    </li>
  );
}

export function Home() {
  const { book, txns, me } = useBook(); const { go, add } = useNav();
  const now = today(); const [ym, setYm] = useState(ymOf(now));
  const tot = totals(book, txns, now), m = monthSum(txns, ym, book), mt = txns.filter(t => t.period === ym);
  const expected = duesFor(addMonths(ym, 1), book, txns).filter(d => d.r.prevMonth).concat(duesFor(ym, book, txns).filter(d => !d.r.prevMonth))
    .filter(d => d.r.type === 'INCOME' && !d.txn && !d.skipped).reduce((s, d) => s + d.r.amount, 0);
  const cats = spendBy(mt, t => t.cat), max = cats[0]?.[1] ?? 0, people = spendBy(mt, t => t.who), via = spendBy(mt, t => t.from);
  const flow = Array.from({ length: 6 }, (_, i) => addMonths(ym, i - 5)).map(k => ({ ym: k, ...monthSum(txns, k, book) }));
  const dues = openDues(now, book, txns).filter(d => daysBetween(now, d.date) <= 15);
  const cards = sortAcc(book).filter(a => a.kind === 'CARD' && !a.closed).map(a => ({ a, s: cardState(a, txns, now) })).filter(c => c.s.billed > 0);
  const all = book.budgets.ALL, left = m.income - m.spent - m.invested;
  return (
    <>
      <header className="page-head"><h1>HELLO, {book.people[me].name}</h1><MonthNav ym={ym} set={setYm} /></header>
      <section className="worth">
        <div className="lead"><span>NET WORTH TODAY</span><strong className="num">{inr(tot.net, false)}</strong></div>
        <a href="#accounts"><span>BANK & CASH</span><b className="num">{inr(tot.bank, false)}</b></a>
        <a href="#accounts"><span>INVESTED</span><b className="num">{inr(tot.invest, false)}</b></a>
        <a href="#accounts"><span>CARDS OWED</span><b className="num">{inr(tot.cards, false)}</b></a>
        {tot.loans > 0 && <a href="#accounts"><span>LOANS OWED</span><b className="num">{inr(tot.loans, false)}</b></a>}
      </section>
      <div className="grid2">
        <section className="panel">
          <h2>{showMonth(ym)}</h2>
          <dl className="sum">
            <div><dt>MONEY IN</dt><dd><Money p={m.income} dec={false} />{expected > 0 && <small>{inr(expected, false)} STILL EXPECTED</small>}</dd></div>
            <div><dt>SPENT</dt><dd><Money p={m.spent} dec={false} />{all && <small>OF {inr(all, false)} TARGET</small>}</dd>{all && <Meter part={m.spent} whole={all} label="SPENT AGAINST MONTHLY TARGET" />}</div>
            <div><dt>INVESTED</dt><dd><Money p={m.invested} dec={false} /></dd></div>
            <div className="last"><dt>LEFT OVER</dt><dd><Money p={left} dec={false} /></dd></div>
          </dl>
        </section>
        <section className="panel"><h2>LAST 6 MONTHS</h2><FlowChart data={flow} onPick={setYm} /></section>
        <section className="panel">
          <h2>WHERE IT WENT</h2>
          {cats.length === 0 ? <p className="empty">NOTHING SPENT IN {showMonth(ym)} YET. <button className="link" onClick={() => add()}>ADD AN ENTRY</button></p> :
            <ul className="bars">{cats.map(([c, v]) => { const b = book.budgets[c]; return (
              <li key={c}><button onClick={() => go(`entries?m=${ym}&cat=${c || 'NONE'}`)}><span>{book.categories[c]?.name ?? 'LOAN EMI'}</span><span className="num">{inr(v, false)} <small>{Math.round((v / m.spent) * 100)}%</small></span><i className="track"><i style={{ width: `${(v / max) * 100}%` }} /></i>{b && v > b && <small className="late">{inr(v - b, false)} OVER TARGET</small>}</button></li>); })}</ul>}
        </section>
        <section className="panel">
          <h2>TO PAY AND RECEIVE</h2>
          {cards.length + dues.length === 0 ? <p className="empty">NOTHING DUE IN THE NEXT 15 DAYS. <a className="link" href="#monthly">ADD BILLS, EMIS AND SALARIES</a></p> : <ul className="lines">
            {cards.map(({ a, s }) => <li className="line" key={a.id}><time>{dayMon(s.due)}</time><div className="grow"><b>{a.name} BILL</b><small className={s.due < now ? 'late' : ''}>{s.due < now ? 'PAST DUE' : `STATEMENT ${dayMon(s.stmt)}`}</small></div><Money p={-s.billed} /><button className="btn small" onClick={() => add({ type: 'TRANSFER', to: a.id, amount: s.billed, who: a.owner })}>PAY</button></li>)}
            {dues.map(d => <DueRow key={d.r.id + d.ym} d={d} />)}</ul>}
        </section>
        <section className="panel">
          <h2>LATEST ENTRIES</h2>
          {txns.length === 0 ? <p className="empty">YOUR BOOK IS READY. <button className="link" onClick={() => add()}>MAKE THE FIRST ENTRY</button></p> : <><ul className="lines">{txns.slice(0, 7).map(t => <TxnRow key={t.id} t={t} dated />)}</ul><a className="link" href="#entries">SEE ALL ENTRIES</a></>}
        </section>
        {cats.length > 0 && <section className="panel">
          <h2>SPENT FOR</h2><ul className="split">{people.map(([w, v]) => <li key={w}><span>{whoName(book, w as Who)}</span><Money p={v} dec={false} /></li>)}</ul>
          <h2>PAID FROM</h2><ul className="split">{via.map(([a, v]) => <li key={a}><span>{book.accounts[a]?.name ?? 'DELETED ACCOUNT'}</span><Money p={v} dec={false} /></li>)}</ul>
        </section>}
      </div>
    </>
  );
}
