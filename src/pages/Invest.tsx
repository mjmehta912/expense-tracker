import { useState } from 'react';
import { useNav } from '../App';
import { useBook } from '../lib/store';
import { dayMon, inr, today } from '../lib/format';
import { held, holdings, type Holding } from '../lib/ledger';
import { refreshPrices } from '../lib/nav';
import { gainText, showNav, showUnits } from '../funds';
import { Field, sortAcc } from '../ui';

const TYPES = [['', 'ALL'], ['STOCKS', 'STOCKS'], ['MUTUAL FUND', 'MUTUAL FUNDS'], ['OTHER', 'OTHER']] as const;
const SORT = { value: ['BIGGEST FIRST', (h: Holding) => h.value], gain: ['MOST PROFIT FIRST', (h: Holding) => h.value - h.cost], loss: ['MOST LOSS FIRST', (h: Holding) => h.cost - h.value], day: ['BEST LAST DAY FIRST', (h: Holding) => h.day ?? -Infinity] } as const;
const tone = (n: number) => (n > 0 ? 'in' : n < 0 ? 'late' : '');

/** Everything held, ours or one family member's, across accounts. */
export function Invest() {
  const { book, txns, put, say } = useBook(); const { q, go } = useNav();
  const [type, setType] = useState(''); const [by, setBy] = useState<keyof typeof SORT>('value'); const [busy, setBusy] = useState(false);
  const all = sortAcc(book).filter(a => a.kind === 'INVEST' && !a.closed), family = [...new Set(all.flatMap(a => a.family ?? []))].sort();
  const of = q.get('of') ?? (all.some(a => !a.family) || !family.length ? 'OURS' : family[0]);
  const whose = all.filter(a => of === 'EVERYONE' || (of === 'OURS' ? !a.family : a.family === of)), typeOf = (s?: string) => (s === 'STOCKS' || s === 'MUTUAL FUND' ? s : 'OTHER');
  const types = TYPES.filter(([t]) => !t || whose.some(a => typeOf(a.sub) === t)), kind = types.some(([t]) => t === type) ? type : '';
  const accs = whose.filter(a => !kind || typeOf(a.sub) === kind), now = today(), rows = accs.flatMap(a => holdings(a, txns, now)), sums = accs.map(a => ({ a, ...held(a, txns, now) }));
  const add = (f: (h: Holding) => number) => rows.reduce((s, h) => s + f(h), 0), value = add(h => h.value), cost = add(h => h.cost), day = add(h => h.day ?? 0), was = add(h => (h.day === undefined ? 0 : h.value - h.day)), booked = sums.reduce((s, x) => s + x.booked, 0);
  const big = rows.filter(h => h.value > 0).sort((a, b) => b.value - a.value), top = big.slice(0, 8), rest = big.slice(8), max = big[0]?.value ?? 0, other = rest.reduce((s, h) => s + h.value, 0);
  const moved = rows.map(h => ({ h, g: h.value - h.cost })).filter(x => x.g).sort((a, b) => Math.abs(b.g) - Math.abs(a.g)).slice(0, 9).sort((a, b) => b.g - a.g), wide = Math.max(1, ...moved.map(x => Math.abs(x.g)));
  const table = [...rows].sort((a, b) => SORT[by][1](b) - SORT[by][1](a)), many = accs.length > 1, open = (h: Holding) => go(`accounts?id=${h.acc.id}`), share = (n: number) => `${((n / value) * 100).toFixed(1)}%`;
  const update = async () => { setBusy(true); const r = await refreshPrices(book, put, true); setBusy(false); say(r.failed ? 'SOME PRICES COULD NOT BE FETCHED. THE LAST KNOWN PRICES ARE KEPT' : 'PRICES ARE UP TO DATE'); };
  if (!all.length) return <><header className="page-head"><h1>INVESTMENTS</h1></header><section className="panel first"><p className="help">ADD A STOCKS OR MUTUAL FUND ACCOUNT TO SEE IT HERE. FOR PARENTS OR A SISTER, CHOOSE FAMILY UNDER WHOSE, AND IT STAYS OUT OF YOUR NET WORTH.</p><a className="btn primary" href="#accounts">GO TO ACCOUNTS</a></section></>;
  return <>
    <header className="page-head"><h1>INVESTMENTS</h1><button className="btn small" disabled={busy} onClick={update}>{busy ? 'UPDATING…' : 'UPDATE PRICES'}</button></header>
    <div className="picks">
      {family.length > 0 && <div className="chips" role="group" aria-label="WHOSE">{[...(all.some(a => !a.family) ? ['OURS'] : []), ...family, 'EVERYONE'].map(p => <button key={p} className="chip" aria-pressed={p === of} onClick={() => go(`invest?of=${encodeURIComponent(p)}`)}>{p}</button>)}</div>}
      {types.length > 2 && <div className="chips" role="group" aria-label="TYPE">{types.map(([t, l]) => <button key={t} className="chip" aria-pressed={t === kind} onClick={() => setType(t)}>{l}</button>)}</div>}
    </div>
    <section className="worth">
      <div className="lead"><span>VALUE NOW</span><strong className="num">{inr(value, false)}</strong></div>
      <div className="big"><span>INVESTED</span><b className="num">{inr(cost, false)}</b></div>
      <div className="big"><span>{value < cost ? 'LOSS' : 'PROFIT'}</span><b className={'num ' + tone(value - cost)}>{gainText(value - cost, cost)}</b></div>
      {was > 0 && <div className="big"><span>LAST DAY</span><b className={'num ' + tone(day)}>{gainText(day, was)}</b></div>}
      {booked !== 0 && <div className="big"><span>BOOKED BY SELLING</span><b className={'num ' + tone(booked)}>{gainText(booked, 0)}</b></div>}
    </section>
    {of !== 'OURS' && <p className="help">{of === 'EVERYONE' ? 'INCLUDES FAMILY ACCOUNTS, WHICH ARE NOT IN YOUR NET WORTH.' : `${of}'S ACCOUNTS ARE ONLY FOR VIEWING HERE. THEY ARE NOT IN YOUR NET WORTH, INCOME OR SPENDING.`}</p>}
    {rows.length === 0 ? <section className="panel"><p className="empty">NOTHING HELD HERE NOW.</p></section> : <>
      <div className="grid2">
        <section className="panel"><h2>WHERE THE MONEY IS</h2><ul className="bars money">{top.map(h => <li key={h.key}><button onClick={() => open(h)}><span>{h.name}</span><span className="num">{inr(h.value, false)} <small>{share(h.value)}</small></span><i className="track"><i style={{ width: `${(h.value / max) * 100}%` }} /></i></button></li>)}
          {rest.length > 0 && <li><button onClick={() => document.getElementById('held')?.scrollIntoView({ behavior: 'smooth' })}><span>{rest.length} OTHERS</span><span className="num">{inr(other, false)} <small>{share(other)}</small></span><i className="track"><i style={{ width: `${Math.min(1, other / max) * 100}%` }} /></i></button></li>}</ul></section>
        <section className="panel"><h2>PROFIT AND LOSS</h2>{moved.length === 0 ? <p className="empty">NO PROFIT OR LOSS YET.</p> : <ul className="bars pnl">{moved.map(({ h, g }) => <li key={h.key}><button onClick={() => open(h)}><span>{h.name}</span><span className="num">{gainText(g, h.cost)}</span><i className="mid"><i className={g < 0 ? 'neg' : 'pos'} style={{ width: `${(Math.abs(g) / wide) * 50}%` }} /></i></button></li>)}</ul>}
          {rows.length > 9 && <p className="help">THE 9 BIGGEST. THE REST ARE IN THE LIST BELOW.</p>}</section>
      </div>
      {many && <section className="panel"><h2>BY ACCOUNT</h2><div className="scroll" tabIndex={0}><table className="stack funds"><thead><tr><th scope="col">ACCOUNT</th>{['INVESTED', 'VALUE NOW', 'PROFIT'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{sums.map(x => <tr key={x.a.id}><th scope="row"><a href={`#accounts?id=${x.a.id}`}>{x.a.name}</a>{x.a.family && <small>{x.a.family}</small>}</th><td data-l="INVESTED">{inr(x.cost, false)}</td><td data-l="VALUE NOW">{inr(x.value, false)}</td><td data-l="PROFIT" className={tone(x.value - x.cost)}>{gainText(x.value - x.cost, x.cost)}</td></tr>)}</tbody></table></div></section>}
      <section className="panel" id="held"><div className="row"><h2>EVERYTHING HELD</h2><Field label="ORDER"><select value={by} onChange={e => setBy(e.target.value as keyof typeof SORT)}>{Object.entries(SORT).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></Field></div>
        <div className="scroll" tabIndex={0}><table className="stack funds"><thead><tr><th scope="col">NAME</th>{['QUANTITY', 'AVG COST', 'PRICE', 'LAST DAY', 'INVESTED', 'VALUE NOW', 'PROFIT'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{table.map(h => <tr key={h.key}><th scope="row"><button onClick={() => open(h)}>{h.name}</button>{many && <small>{h.acc.name}{h.acc.family && ` · ${h.acc.family}`}</small>}</th>
            <td data-l="QUANTITY">{h.units ? showUnits(h.units) : '–'}</td><td data-l="AVG COST">{h.units && h.cost > 0 ? showNav(Math.round(h.cost / h.units) / 100) : '–'}</td><td data-l="PRICE">{h.px ? <span>{showNav(h.px.nav)} <small>{dayMon(h.px.date)}</small></span> : '–'}</td><td data-l="LAST DAY" className={tone(h.day ?? 0)}>{h.day === undefined ? '–' : gainText(h.day, h.value - h.day)}</td>
            <td data-l="INVESTED">{inr(h.cost, false)}</td><td data-l="VALUE NOW">{inr(h.value, false)}</td><td data-l="PROFIT" className={tone(h.value - h.cost)}>{gainText(h.value - h.cost, h.cost)}</td></tr>)}</tbody></table></div>
        <p className="help">LAST DAY IS THE CHANGE FROM THE PRICE BEFORE THE ONE SHOWN. STOCKS USE CLOSING PRICES, FUNDS THE LATEST NAV.</p></section></>}
  </>;
}
