import { useState, type FormEvent } from 'react';
import { useBook, whoName } from '../lib/store';
import type { Goal, Recurring } from '../lib/types';
import { addMonths, clean, inr, newId, showMonth, toInput, toPaise, today, ymOf } from '../lib/format';
import { balance, duesFor, isOurs, monthSum, ours, spendBy } from '../lib/ledger';
import { EVERY, monthDay, RecurringForm } from '../forms';
import { AccountSelect, Field, Icon, Meter, Modal, Money, MonthNav, sortAcc } from '../ui';
import { DueRow } from './Home';

export function Monthly() {
  const { book, txns } = useBook(); const [ym, setYm] = useState(ymOf(today())); const [form, setForm] = useState<{ rec?: Recurring } | null>(null);
  const dues = duesFor(ym, book, txns), all = Object.values(book.recurring).sort((a, b) => a.name.localeCompare(b.name));
  const sum = (inc: boolean) => dues.filter(d => isOurs(book, d.r) && (d.r.type === 'INCOME') === inc && !d.skipped).reduce((s, d) => s + d.amount, 0);
  return <>
    <header className="page-head"><h1>BILLS & SALARY</h1><div className="row"><MonthNav ym={ym} set={setYm} /><button className="btn" onClick={() => setForm({})}><Icon n="plus" />ADD</button></div></header>
    <section className="panel"><h2>{showMonth(ym)}</h2>
      {dues.length === 0 ? <p className="empty">ADD RENT, EMIS, SIPS AND SALARIES ONCE. THEY SHOW UP WHEN DUE, AND YOU PICK WHOSE ACCOUNT PAID. SALARY PAID IN TWO PARTS? ADD ONE ITEM FOR EVERY MONTH AND ONE FOR EVERY 3 MONTHS.</p> : <><p className="help">COMING IN {inr(sum(true), false)} · GOING OUT {inr(sum(false), false)}</p><ul className="lines">{dues.map(d => <DueRow key={d.r.id} d={d} />)}</ul></>}</section>
    {all.length > 0 && <section className="panel"><h2>ALL REPEATING ITEMS</h2><ul className="lines">{all.map(r => <li key={r.id}><button className="line" onClick={() => setForm({ rec: r })}><div className="grow"><b>{r.name}</b><small>{[(r.every ?? 1) > 1 && EVERY[r.every!], monthDay(r), book.accounts[r.from ?? '']?.name, r.to && `TO ${book.accounts[r.to]?.name}`, whoName(book, r.who), r.end && `UNTIL ${showMonth(r.end)}`].filter(Boolean).join(' · ')}</small></div><Money p={r.type === 'INCOME' ? r.amount : -r.amount} sign /></button></li>)}</ul></section>}
    {form && <RecurringForm {...form} onClose={() => setForm(null)} />}
  </>;
}

function BudgetForm({ id, onClose }: { id: string; onClose: () => void }) {
  const { book, txns: every, put, say } = useBook(), txns = ours(book, every); const [cat, setCat] = useState(id); const [v, setV] = useState(toInput(book.budgets[id])); const [err, setErr] = useState('');
  const m = ymOf(today()), past = [1, 2, 3].map(n => txns.filter(t => ymOf(t.date) === addMonths(m, -n) && (cat === 'ALL' || t.cat === cat))).map(l => spendBy(l, () => 'x')[0]?.[1] ?? 0).filter(x => x > 0);
  return <Modal title="MONTHLY SPENDING LIMIT" onClose={onClose}><form className="form" onSubmit={e => { e.preventDefault(); const p = toPaise(v); if (!p || p <= 0) return setErr('ENTER AN AMOUNT MORE THAN ZERO.'); put(['budgets', cat], p); say('LIMIT SAVED'); onClose(); }}>
    <Field label="FOR" wide><select required disabled={!!id} value={cat} onChange={e => setCat(e.target.value)}><option value="">CHOOSE</option><option value="ALL">ALL SPENDING</option>{Object.values(book.categories).filter(c => c.kind === 'EXPENSE' && !c.hidden).sort((a, b) => a.name.localeCompare(b.name)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
    <Field label="SPEND NO MORE THAN" wide hint={past.length ? `YOU USUALLY SPEND ABOUT ${inr(Math.round(past.reduce((a, b) => a + b) / past.length / 100) * 100)} A MONTH` : undefined}><input required inputMode="decimal" value={v} onChange={e => setV(e.target.value)} /></Field>
    {err && <p className="err wide" role="alert">{err}</p>}
    <div className="actions wide">{id && <button type="button" className="btn danger" onClick={() => { put(['budgets', id], undefined); onClose(); }}>REMOVE</button>}<button className="btn primary">SAVE LIMIT</button></div></form></Modal>;
}
function GoalForm({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const { book, put, say } = useBook(); const [g, setG] = useState<Partial<Goal>>(goal ?? {}); const [t, setT] = useState(toInput(goal?.target)); const [s, setS] = useState(toInput(goal?.saved)); const [err, setErr] = useState('');
  function submit(e: FormEvent) { e.preventDefault(); const target = toPaise(t), saved = s ? toPaise(s) : 0; if (!target || target <= 0 || saved === null) return setErr('CHECK THE AMOUNTS.'); const id = goal?.id ?? newId(); put(['goals', id], { id, name: clean(g.name!), target, by: g.by || undefined, account: g.account || undefined, saved: g.account ? undefined : saved }); say('GOAL SAVED'); onClose(); }
  return <Modal title={goal ? 'EDIT GOAL' : 'NEW SAVING GOAL'} onClose={onClose}><form className="form" onSubmit={submit}>
    <Field label="SAVING FOR" wide><input required maxLength={40} value={g.name ?? ''} onChange={e => setG({ ...g, name: e.target.value })} placeholder="EMERGENCY FUND" /></Field>
    <Field label="TARGET AMOUNT"><input required inputMode="decimal" value={t} onChange={e => setT(e.target.value)} /></Field><Field label="REACH IT BY"><input type="month" value={g.by ?? ''} onChange={e => setG({ ...g, by: e.target.value })} /></Field>
    <Field label="TRACK AN ACCOUNT" hint="ITS BALANCE BECOMES YOUR PROGRESS" wide><AccountSelect book={book} value={g.account} onChange={account => setG({ ...g, account })} kinds={['BANK', 'CASH', 'INVEST']} required={false} empty="NO, I WILL TYPE THE AMOUNT SAVED" /></Field>
    {!g.account && <Field label="SAVED SO FAR" wide><input inputMode="decimal" value={s} onChange={e => setS(e.target.value)} /></Field>}{err && <p className="err wide" role="alert">{err}</p>}
    <div className="actions wide">{goal && <button type="button" className="btn danger" onClick={() => { put(['goals', goal.id], undefined); say('GOAL DELETED', () => put(['goals', goal.id], goal)); onClose(); }}>DELETE</button>}<button className="btn primary">SAVE GOAL</button></div></form></Modal>;
}

export function Targets() {
  const { book, txns: every } = useBook(), txns = ours(book, every); const now = today(), [ym, setYm] = useState(ymOf(now)); const [bud, setBud] = useState<string | null>(null); const [goal, setGoal] = useState<{ goal?: Goal } | null>(null);
  const by = new Map(spendBy(txns.filter(t => ymOf(t.date) === ym), t => t.cat)); const total = monthSum(txns, ym, book).spent;
  const buds = Object.entries(book.budgets).map(([id, b]) => ({ id, b, name: id === 'ALL' ? 'ALL SPENDING' : book.categories[id]?.name ?? '?', v: id === 'ALL' ? total : by.get(id) ?? 0 })).sort((a, b) => (a.id === 'ALL' ? -1 : b.id === 'ALL' ? 1 : b.v / b.b - a.v / a.b));
  const goals = Object.values(book.goals);
  return <>
    <header className="page-head"><h1>LIMITS & GOALS</h1><MonthNav ym={ym} set={setYm} /></header>
    <section className="panel"><div className="row"><h2>SPENDING LIMITS</h2><button className="btn small" onClick={() => setBud('')}><Icon n="plus" />ADD</button></div>
      {buds.length === 0 && <p className="empty">SET A LIMIT FOR THE WHOLE MONTH OR FOR ONE CATEGORY, SUCH AS EATING OUT.</p>}
      <ul className="targets">{buds.map(x => <li key={x.id}><button onClick={() => setBud(x.id)}><b>{x.name}</b><span className="num">{inr(x.v, false)} OF {inr(x.b, false)}</span><Meter part={x.v} whole={x.b} label={`${x.name}: ${inr(x.v)} OF ${inr(x.b)}`} /><small className={x.v > x.b ? 'late' : ''}>{x.v > x.b ? `${inr(x.v - x.b, false)} OVER` : `${inr(x.b - x.v, false)} LEFT`}</small></button></li>)}</ul></section>
    <section className="panel"><div className="row"><h2>SAVING GOALS</h2><button className="btn small" onClick={() => setGoal({})}><Icon n="plus" />ADD</button></div>
      {goals.length === 0 && <p className="empty">{sortAcc(book).some(a => a.kind === 'INVEST') ? 'NAME WHAT YOU ARE SAVING FOR AND LINK IT TO AN ACCOUNT TO TRACK IT AUTOMATICALLY.' : 'NAME WHAT YOU ARE SAVING FOR.'}</p>}
      <ul className="targets">{goals.map(g => { const a = book.accounts[g.account ?? ''], v = a ? balance(a, every, now) : g.saved ?? 0, need = g.target - v; const months = g.by ? (+g.by.slice(0, 4) - +now.slice(0, 4)) * 12 + +g.by.slice(5) - +now.slice(5, 7) + 1 : 0;
        return <li key={g.id}><button onClick={() => setGoal({ goal: g })}><b>{g.name}</b><span className="num">{inr(v, false)} OF {inr(g.target, false)}</span><div className="goal"><Meter part={Math.min(v, g.target)} whole={g.target} label={`${g.name} PROGRESS`} /></div><small>{need <= 0 ? 'REACHED' : g.by ? (months > 0 ? `SAVE ${inr(Math.ceil(need / months / 100) * 100, false)} A MONTH TO REACH IT BY ${showMonth(g.by)}` : `${inr(need, false)} SHORT AT ${showMonth(g.by)}`) : `${inr(need, false)} TO GO`}</small></button></li>; })}</ul></section>
    {bud !== null && <BudgetForm id={bud} onClose={() => setBud(null)} />}{goal && <GoalForm {...goal} onClose={() => setGoal(null)} />}
  </>;
}
