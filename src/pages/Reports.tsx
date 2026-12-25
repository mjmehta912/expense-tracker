import { useState } from 'react';
import { leave } from '../lib/firebase';
import { useNav } from '../App';
import { useBook } from '../lib/store';
import type { Category } from '../lib/types';
import { addMonths, clean, inr, monShort, monthRange, newId, today, ymOf } from '../lib/format';
import { catKey, catName, isSpend, monthSum, ours, spendBy } from '../lib/ledger';
import { Field, FlowChart, Icon, Modal, Money } from '../ui';
import { PinSettings } from '../lock';
import { csv, save, txnCsv } from './Entries';

export function Reports() {
  const { book, txns: every } = useBook(), txns = ours(book, every); const { go } = useNav(); const now = ymOf(today());
  const fyOf = (m: string) => +m.slice(0, 4) - (+m.slice(5) < 4 ? 1 : 0); const [fy, setFy] = useState(fyOf(now));
  const months = Array.from({ length: 12 }, (_, i) => addMonths(`${fy}-04`, i)), sums = months.map(m => monthSum(txns, m, book)), yr = txns.filter(t => ymOf(t.date) >= months[0] && ymOf(t.date) <= months[11]);
  const name = (id: string) => catName(book, id);
  const inc = new Map<string, number>(); for (const t of yr) if (t.type === 'INCOME') inc.set(catKey(t), (inc.get(catKey(t)) ?? 0) + t.amount);
  const cell = (cat: string, m: string, income: boolean) => yr.reduce((s, t) => s + (ymOf(t.date) === m && catKey(t) === cat && (income ? t.type === 'INCOME' : isSpend(t)) ? t.amount : 0), 0);
  const link = (m: string) => { const x = monthRange(m); return `entries?from=${x.from}&to=${x.to}`; };
  type R = { label: string; v: number[]; cls?: string; cat?: string };
  const rows: R[] = [
    ...[...inc.keys()].map(c => ({ label: name(c), v: months.map(m => cell(c, m, true)), cat: c })), { label: 'TOTAL IN', v: sums.map(s => s.income), cls: 'tot' },
    ...spendBy(yr, catKey).map(([c]) => ({ label: name(c), v: months.map(m => cell(c, m, false)), cat: c })), { label: 'TOTAL SPENT', v: sums.map(s => s.spent), cls: 'tot' },
    { label: 'INVESTED', v: sums.map(s => s.invested) }, { label: 'LEFT OVER', v: sums.map(s => s.income - s.spent - s.invested), cls: 'tot' }];
  const add = (v: number[]) => v.reduce((a, b) => a + b, 0), I = add(sums.map(s => s.income)), S = add(sums.map(s => s.spent)), payees = spendBy(yr.filter(t => t.payee), t => t.payee).slice(0, 8), title = `APR ${fy} – MAR ${fy + 1}`;
  return <>
    <header className="page-head"><h1>REPORTS</h1><div className="monthnav"><button className="iconbtn" aria-label="PREVIOUS YEAR" onClick={() => setFy(fy - 1)}><Icon n="left" /></button><strong>{title}</strong><button className="iconbtn" aria-label="NEXT YEAR" onClick={() => setFy(fy + 1)}><Icon n="right" /></button></div></header>
    <div className="grid2"><section className="panel"><h2>YEAR SO FAR</h2><dl className="sum"><div><dt>MONEY IN</dt><dd><Money p={I} dec={false} /></dd></div><div><dt>SPENT</dt><dd><Money p={S} dec={false} /></dd></div><div className="last"><dt>SAVED OR INVESTED</dt><dd><Money p={I - S} dec={false} />{I > 0 && <small>{Math.round(((I - S) / I) * 100)}% OF MONEY IN</small>}</dd></div></dl></section>
      <section className="panel"><h2>MONTH BY MONTH</h2><FlowChart data={months.map((ym, i) => ({ ym, ...sums[i] }))} onPick={m => go(link(m))} /></section></div>
    <section className="panel"><div className="row"><h2>FULL YEAR</h2><button className="link" onClick={() => csv(`YEAR-${fy}-${fy + 1}.csv`, [['', ...months, 'TOTAL'], ...rows.map(r => [r.label, ...r.v.map(x => x / 100), add(r.v) / 100])])}>DOWNLOAD FOR EXCEL</button></div>
      <div className="scroll" tabIndex={0}><table><thead><tr><th scope="col">CATEGORY</th>{months.map(m => <th scope="col" key={m}>{monShort(m)}</th>)}<th scope="col">TOTAL</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i} className={r.cls}><th scope="row">{r.label}</th>{r.v.map((v, j) => <td key={j}>{v ? r.cat !== undefined ? <button onClick={() => go(`${link(months[j])}&cat=${r.cat || 'NONE'}`)}>{inr(v, false)}</button> : inr(v, false) : '–'}</td>)}<td>{inr(add(r.v), false)}</td></tr>)}</tbody></table></div></section>
    {payees.length > 0 && <section className="panel"><h2>MOST PAID TO</h2><ul className="split">{payees.map(([p, v]) => <li key={p}><span>{p}</span><Money p={v} dec={false} /></li>)}</ul></section>}
  </>;
}

function CatForm({ c, onClose }: { c?: Category; onClose: () => void }) {
  const { book, put, say } = useBook(); const [name, setName] = useState(c?.name ?? ''); const [kind, setKind] = useState<Category['kind']>(c?.kind ?? 'EXPENSE'); const [hidden, setHidden] = useState(!!c?.hidden); const [err, setErr] = useState('');
  return <Modal title={c ? 'EDIT CATEGORY' : 'NEW CATEGORY'} onClose={onClose}><form className="form" onSubmit={e => { e.preventDefault(); const n = clean(name); if (Object.values(book.categories).some(x => x.name === n && x.id !== c?.id && x.kind === kind)) return setErr('THIS CATEGORY ALREADY EXISTS.'); const id = c?.id ?? newId(); put(['categories', id], { id, name: n, kind, hidden: hidden || undefined }); say('CATEGORY SAVED'); onClose(); }}>
    <Field label="NAME" wide><input autoFocus required maxLength={30} value={name} onChange={e => setName(e.target.value)} /></Field>
    {!c && <Field label="USED FOR" wide><select value={kind} onChange={e => setKind(e.target.value as Category['kind'])}><option value="EXPENSE">SPENDING</option><option value="INCOME">MONEY IN</option></select></Field>}
    {c && <label className="check wide"><input type="checkbox" checked={hidden} onChange={e => setHidden(e.target.checked)} />HIDE FROM NEW ENTRIES</label>}{err && <p className="err wide" role="alert">{err}</p>}
    <div className="actions wide"><button className="btn primary">SAVE</button></div></form></Modal>;
}

export function Settings() {
  const { book, txns, user, invite, put, say } = useBook(); const [link, setLink] = useState(''); const [cat, setCat] = useState<{ c?: Category } | null>(null);
  const [theme, setTheme] = useState(localStorage.getItem('theme') ?? ''); const joined = !!book.people.p2.uid;
  const make = async () => { try { setLink(`${location.origin}/?join=${await invite()}`); } catch { say('COULD NOT MAKE AN INVITE. CHECK YOUR CONNECTION'); } };
  const share = async () => { try { if (navigator.share) await navigator.share({ title: 'GHAR KHATA', url: link }); else { await navigator.clipboard.writeText(link); say('LINK COPIED'); } } catch { /* share sheet closed */ } };
  const rename = (p: 'p1' | 'p2', v: string) => { const n = clean(v); if (n && n !== book.people[p].name) { put(['people', p], { ...book.people[p], name: n }); say('NAME SAVED'); } };
  return <>
    <header className="page-head"><h1>SETTINGS</h1></header>
    <div className="grid2">
      <section className="panel"><h2>PEOPLE</h2><div className="form"><Field label="FIRST PERSON"><input defaultValue={book.people.p1.name} maxLength={20} onBlur={e => rename('p1', e.target.value)} /></Field><Field label="SECOND PERSON"><input defaultValue={book.people.p2.name} maxLength={20} onBlur={e => rename('p2', e.target.value)} /></Field></div>
        {joined ? <p className="help">BOTH OF YOU ARE CONNECTED TO THIS BOOK.</p> : link ? <><Field label={`SEND THIS LINK TO ${book.people.p2.name}`} hint="WORKS ONCE, FOR 7 DAYS"><input className="raw" readOnly value={link} onFocus={e => e.target.select()} /></Field><button className="btn primary" onClick={share}>SHARE LINK</button></> : <><p className="help">{book.people.p2.name} GETS A SEPARATE LOGIN AND SEES THE SAME BOOK.</p><button className="btn primary" onClick={make}>INVITE {book.people.p2.name}</button></>}</section>
      <section className="panel"><h2>YOUR DATA</h2><p className="help">{txns.length} ENTRIES IN THE BOOK.</p><div className="row start"><button className="btn" onClick={() => txnCsv(`ALL-ENTRIES-${today()}.csv`, txns, book)}>ALL ENTRIES FOR EXCEL</button><button className="btn" onClick={() => save(`BOOK-COPY-${today()}.json`, JSON.stringify({ book, txns }, null, 1), 'application/json')}>FULL COPY</button></div>
        <h2>LOOK</h2><Field label="THEME"><select value={theme} onChange={e => { const v = e.target.value; setTheme(v); if (v) { localStorage.setItem('theme', v); document.documentElement.dataset.theme = v; } else { localStorage.removeItem('theme'); delete document.documentElement.dataset.theme; } }}><option value="">SAME AS DEVICE</option><option value="light">LIGHT</option><option value="dark">DARK</option></select></Field>
        <PinSettings />
        <h2>LOGIN</h2><p className="help raw">{user?.email}</p><p className="help">SIGNING OUT ALSO ERASES THE COPY OF YOUR BOOK KEPT ON THIS DEVICE.</p><button className="btn" onClick={() => leave()}>SIGN OUT</button></section>
      <section className="panel span"><div className="row"><h2>CATEGORIES</h2><button className="btn small" onClick={() => setCat({})}><Icon n="plus" />ADD</button></div>
        {(['EXPENSE', 'INCOME'] as const).map(k => <div key={k}><h3>{k === 'EXPENSE' ? 'SPENDING' : 'MONEY IN'}</h3><div className="chips">{Object.values(book.categories).filter(c => c.kind === k).sort((a, b) => a.name.localeCompare(b.name)).map(c => <button key={c.id} className={c.hidden ? 'chip off' : 'chip'} onClick={() => setCat({ c })}>{c.name}{c.hidden ? ' (HIDDEN)' : ''}</button>)}</div></div>)}</section>
    </div>{cat && <CatForm {...cat} onClose={() => setCat(null)} />}
  </>;
}
