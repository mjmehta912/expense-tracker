import { useEffect, useState, type FormEvent } from 'react';
import type { Account, Fund } from './lib/types';
import { useBook } from './lib/store';
import { clean, dayMon, inr, newId, showDate, toInput, toPaise, today } from './lib/format';
import { balance, baseCost, fundState, fundsOf, toUnits } from './lib/ledger';
import { findShares, latestNav, refreshPrices, searchFunds, shareList, type Price } from './lib/nav';
import { Field, Icon, Modal } from './ui';

export const showNav = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 4 });
export const showUnits = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 4 });
export const gainText = (g: number, cost: number) => `${g < 0 ? '−' : g > 0 ? '+' : ''}${inr(Math.abs(g), false)}${cost > 0 ? ` (${Math.abs((g / cost) * 100).toFixed(1)}%)` : ''}`;

interface Pick { name: string; code?: number; isin?: string; px?: Price }
const find = async (stock: boolean, q: string): Promise<Pick[]> => (stock ? findShares(await shareList(), q).map(s => ({ name: `${s.symbol} · ${s.name}`, isin: s.isin, px: s.px })) : searchFunds(q));

export function FundPanel({ acc }: { acc: Account }) {
  const { book, txns, put, say } = useBook(); const [form, setForm] = useState<{ fund?: Fund } | null>(null); const [busy, setBusy] = useState(false);
  const stock = acc.sub === 'STOCKS', has = fundsOf(acc).length > 0, s = fundState(acc, txns, today());
  const update = async () => { setBusy(true); const r = await refreshPrices(book, put, true); setBusy(false); say(r.failed ? 'SOME PRICES COULD NOT BE FETCHED. THE LAST KNOWN PRICES ARE KEPT' : 'PRICES ARE UP TO DATE'); };
  return (
    <section className="panel"><div className="funds-head"><h2>{stock ? 'SHARES' : 'FUNDS'}</h2><div className="row">{has && <button className="btn small" disabled={busy} onClick={update}>{busy ? 'UPDATING…' : 'UPDATE PRICES'}</button>}<button className="btn small" onClick={() => setForm({})}><Icon n="plus" />{stock ? 'ADD SHARE' : 'ADD FUND'}</button></div></div>
      {!has ? <p className="empty">{stock ? 'LIST EACH SHARE WITH ITS QUANTITY, AND ITS VALUE FOLLOWS THE CLOSING PRICE.' : 'LIST EACH FUND WITH ITS UNITS, AND ITS VALUE FOLLOWS THE DAILY NAV.'} THE LIST THEN REPLACES THE TOTAL OF {inr(balance(acc, txns, today()), false)} YOU TYPED FOR THIS ACCOUNT, SO ADD ALL OF THEM IN ONE GO.</p> : <>
        <div className="scroll" tabIndex={0}><table className="stack funds"><thead><tr><th scope="col">{stock ? 'SHARE' : 'FUND'}</th>{[stock ? 'QUANTITY' : 'UNITS', stock ? 'PRICE' : 'NAV', 'INVESTED', 'VALUE NOW', 'GAIN'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{s.rows.map(({ f, units, cost, value }) => <tr key={f.id}><th scope="row"><button onClick={() => setForm({ fund: f })}>{f.name}</button></th><td data-l={stock ? 'QUANTITY' : 'UNITS'}>{showUnits(units)}</td><td data-l={stock ? 'PRICE' : 'NAV'}><span>{showNav(f.px.nav)} <small>{dayMon(f.px.date)}</small></span></td><td data-l="INVESTED">{inr(cost, false)}</td><td data-l="VALUE NOW">{inr(value, false)}</td><td data-l="GAIN" className={value < cost ? 'late' : 'in'}>{gainText(value - cost, cost)}</td></tr>)}
            {s.loose !== 0 && <tr><th scope="row">{stock ? 'NOT LINKED TO A SHARE YET' : 'NOT LINKED TO A FUND YET'}</th><td data-l={stock ? 'QUANTITY' : 'UNITS'}>–</td><td data-l={stock ? 'PRICE' : 'NAV'}>–</td><td data-l="INVESTED">{inr(s.loose, false)}</td><td data-l="VALUE NOW">{inr(s.loose, false)}</td><td data-l="GAIN">–</td></tr>}</tbody></table></div>
        {s.loose !== 0 && <p className="help">OPEN THE ENTRY IN THE STATEMENT BELOW AND CHOOSE ITS {stock ? 'SHARE' : 'FUND'}.</p>}
        <p className="help">{stock ? 'TAP A SHARE TO CHANGE ITS QUANTITY, ALSO AFTER A BONUS OR SPLIT. PRICES ARE THE LAST CLOSING PRICE, UPDATED EACH EVENING.' : 'TAP A FUND TO CHANGE ITS UNITS. NAV IS FETCHED WHEN YOU OPEN THE APP AND CAN BE A DAY OR TWO BEHIND.'}</p></>}
      {form && <FundForm acc={acc} fund={form.fund} onClose={() => setForm(null)} />}</section>
  );
}

function FundForm({ acc, fund, onClose }: { acc: Account; fund?: Fund; onClose: () => void }) {
  const { txns, put, say } = useBook(); const stock = acc.sub === 'STOCKS', avg = stock && !fund; const now = fund && fundState(acc, txns).rows.find(r => r.f.id === fund.id);
  const [q, setQ] = useState(''); const [list, setList] = useState<Pick[] | null>(null); const [msg, setMsg] = useState('');
  const [pick, setPick] = useState<Pick | undefined>(fund); const [px, setPx] = useState<Price | undefined>(fund?.px);
  const [units, setUnits] = useState(now ? String(now.units) : ''); const [cost, setCost] = useState(now ? toInput(now.cost) : ''); const [err, setErr] = useState('');
  useEffect(() => {
    const s = q.trim(); setList(null); setMsg('');
    if (pick || s.length < (stock ? 2 : 3)) return;
    let live = true;
    const t = setTimeout(() => { setMsg('SEARCHING…'); find(stock, s).then(l => { if (live) { setList(l); setMsg(l.length ? '' : stock ? 'NO SHARE FOUND. TRY ITS NSE SYMBOL.' : 'NO FUND FOUND. TRY FEWER WORDS.'); } }, () => live && setMsg('COULD NOT SEARCH. CHECK YOUR CONNECTION AND TRY AGAIN.')); }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [q, pick, stock]);
  useEffect(() => {
    if (!pick?.code || px) return;
    let live = true; setMsg('GETTING THE LATEST NAV…');
    latestNav(pick.code).then(p => { if (live) { setPx(p); setMsg(''); } }, () => { if (live) { setPick(undefined); setErr('NO NAV FOR THIS FUND RIGHT NOW. TRY AGAIN OR PICK ANOTHER.'); } });
    return () => { live = false; };
  }, [pick, px]);
  const u = toUnits(units), each = avg ? toUnits(cost) : null, c = !avg ? toPaise(cost) : u !== null && each !== null ? Math.round(u * each * 100) : null, worth = u && px ? Math.round(u * px.nav * 100) : undefined;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!pick || !px) return setErr(`SEARCH AND CHOOSE YOUR ${stock ? 'SHARE' : 'FUND'} FIRST.`);
    if (u === null || (!fund && u === 0)) return setErr(stock ? 'ENTER THE QUANTITY AS A NUMBER, LIKE 10.' : 'ENTER THE UNITS AS A NUMBER, LIKE 152.347.');
    if (c === null || (!fund && c < 0)) return setErr(avg ? 'ENTER THE AVERAGE BUY PRICE AS A NUMBER, LIKE 1235.50.' : 'ENTER THE AMOUNT INVESTED AS A NUMBER.');
    // What you type is today's total. Units bought through entries are kept apart, so they are taken off here.
    const v: Fund = { id: fund?.id ?? newId(), code: pick.code, isin: pick.isin, name: clean(pick.name), px, units: u - (now ? now.units - fund!.units : 0), cost: c };
    if (now) v.cost = c === now.cost && v.units === fund!.units ? fund!.cost : baseCost(acc, txns, v, c);
    if (!fundsOf(acc).length) put(['accounts', acc.id, 'fundsAt'], Date.now());
    put(['accounts', acc.id, 'funds', v.id], v); say(fund ? 'UPDATED' : stock ? 'SHARE ADDED' : 'FUND ADDED'); onClose();
  }
  const remove = () => { put(['accounts', acc.id, 'funds', fund!.id], undefined); say(fundsOf(acc).length === 1 ? 'REMOVED. THE OLD TOTAL IS BACK' : 'REMOVED', () => put(['accounts', acc.id, 'funds', fund!.id], fund)); onClose(); };
  return (
    <Modal title={`${fund ? 'EDIT' : 'ADD'} ${stock ? 'SHARE' : 'FUND'}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {!pick ? <Field label={stock ? 'SEARCH SHARE OR SYMBOL' : 'SEARCH FUND NAME'} wide hint={msg || (stock ? 'LIKE RELIANCE OR TATA POWER. ETFS ARE HERE TOO.' : 'TYPE AT LEAST 3 LETTERS, LIKE PARAG PARIKH FLEXI')}><input autoFocus value={q} onChange={e => { setQ(e.target.value); setErr(''); }} /></Field>
          : <div className="field wide"><span>{stock ? 'SHARE' : 'FUND'}</span><b>{clean(pick.name)}</b><small>{px ? `${stock ? 'CLOSED AT' : 'NAV'} ${showNav(px.nav)} ON ${showDate(px.date)}` : msg}</small>{!fund && <button type="button" className="link picker" onClick={() => { setPick(undefined); setPx(undefined); }}>CHOOSE ANOTHER</button>}</div>}
        {!pick && list && list.length > 0 && <div className="wide">{!stock && <p className="help">CHECK DIRECT OR REGULAR, AND GROWTH OR IDCW, AGAINST YOUR STATEMENT.</p>}<ul className="lines results">{list.slice(0, 40).map(x => <li key={x.code ?? x.isin}><button type="button" className="line" onClick={() => { setPick(x); setPx(x.px); setErr(''); }}><b>{x.name.toUpperCase()}</b></button></li>)}</ul>{list.length > 40 && <p className="help">{list.length - 40} MORE. TYPE MORE OF THE NAME.</p>}</div>}
        {pick && <><Field label={stock ? 'QUANTITY YOU HOLD' : 'UNITS YOU HOLD'} hint={worth !== undefined && `WORTH ${inr(worth)}`}><input required inputMode="decimal" value={units} onChange={e => setUnits(e.target.value)} placeholder={stock ? '10' : '152.347'} /></Field>
          <Field label={avg ? 'AVERAGE BUY PRICE' : 'AMOUNT INVESTED'} hint={avg && c !== null && u ? `INVESTED ${inr(c)}` : undefined}><input required inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} placeholder={avg ? '1235.50' : '50000'} /></Field></>}
        {err && <p className="err wide" role="alert">{err}</p>}
        {pick && <div className="actions wide">{fund && <button type="button" className="btn danger" onClick={remove}>REMOVE</button>}<button className="btn primary" disabled={!px}>{stock ? 'SAVE SHARE' : 'SAVE FUND'}</button></div>}
      </form>
    </Modal>
  );
}
