import { useEffect, useState, type FormEvent } from 'react';
import { useNav } from '../App';
import { useBook } from '../lib/store';
import type { FileInfo, Service, Vehicle } from '../lib/types';
import { clean, dayMon, fyRange, inr, newId, showDate, toPaise, today } from '../lib/format';
import { catKey, catName, spendBy } from '../lib/ledger';
import { alerts, kmNow, papers, PAPERS, readDoc, services, showKm, spentOn, vehicles } from '../lib/garage';
import { AccountSelect, Field, Icon, Modal, Money } from '../ui';
import { TxnRow } from './Entries';

const KINDS = ['CAR', 'BIKE', 'SCOOTER', 'OTHER'], FUELS = ['PETROL', 'DIESEL', 'CNG', 'ELECTRIC', 'HYBRID'], DOCS = ['RC', 'INSURANCE', 'PUC', 'SERVICE BILL', 'PURCHASE BILL', 'OTHER'];
const toKm = (s: string) => { const n = s.replace(/[,\s]/g, ''); return n === '' ? undefined : /^\d{1,7}$/.test(n) ? Number(n) : null; };
const code = (s?: string) => clean(s ?? '').replace(/ /g, '') || undefined;
const KM_ERR = 'ENTER THE KM AS A WHOLE NUMBER, LIKE 24500.';

export function Garage() {
  const { book, txns } = useBook(); const { q, go, add } = useNav(); const now = today(), fy = fyRange();
  const [form, setForm] = useState<{ v?: Vehicle } | null>(null); const [serv, setServ] = useState<{ s?: Service } | null>(null); const [doc, setDoc] = useState<FileInfo | 'new' | null>(null); const [cap, setCap] = useState(20);
  const sel = book.garage[q.get('id') ?? ''], due = alerts(book, now), total = (l: typeof txns) => l.reduce((s, t) => s + t.amount, 0);
  const inFy = (l: typeof txns) => l.filter(t => t.date >= fy.from && t.date <= fy.to);
  if (sel) {
    const mine = spentOn(sel.id, txns), hist = services(sel), files = Object.values(sel.files ?? {}).sort((a, b) => b.at - a.at), km = kmNow(sel);
    return <>
      <header className="page-head"><h1><button className="iconbtn" aria-label="BACK TO GARAGE" onClick={() => go('garage')}><Icon n="left" /></button>{sel.name}</h1>
        <div className="row"><button className="btn small" onClick={() => add({ type: 'EXPENSE', car: sel.id })}><Icon n="plus" />EXPENSE</button><button className="btn small" onClick={() => setForm({ v: sel })}>EDIT OR DELETE</button></div></header>
      <section className="panel acc-top"><div><span>SPENT THIS FINANCIAL YEAR</span><strong className="num">{inr(total(inFy(mine)), false)}</strong><small>{inr(total(mine), false)} IN ALL{sel.sold && ' · SOLD'}</small></div></section>
      <div className="grid2">
        <section className="panel"><h2>DETAILS</h2><ul className="split">{([['OWNER', sel.owner], ['NUMBER PLATE', sel.plate], ['TYPE', [sel.kind, sel.fuel].filter(Boolean).join(' · ')], ['BOUGHT ON', sel.bought && showDate(sel.bought)], ['KM READING', km > 0 && showKm(km)], [sel.fuel === 'ELECTRIC' ? 'MOTOR NUMBER' : 'ENGINE NUMBER', sel.engine], ['CHASSIS NUMBER', sel.chassis]] as const).map(([l, v]) => v && <li key={l}><span>{l}</span><b>{v}</b></li>)}</ul></section>
        <section className="panel"><h2>VALID UNTIL</h2><ul className="split">{papers(sel).map(([l, d]) => { const a = due.find(x => x.v.id === sel.id && x.what === l); return <li key={l}><span>{l}</span>{d ? <span className="right"><b>{showDate(d)}</b>{a && <small className={a.late ? 'late' : ''}>{a.note}</small>}</span> : <button className="link" onClick={() => setForm({ v: sel })}>ADD DATE</button>}</li>; })}</ul></section>
        <section className="panel"><div className="row"><h2>DOCUMENTS</h2><button className="btn small" onClick={() => setDoc('new')}><Icon n="plus" />ADD DOCUMENT</button></div>
          {!files.length ? <p className="empty">KEEP PHOTOS OR PDFS OF THE RC, INSURANCE, PUC AND BILLS HERE. ONLY THE PEOPLE IN THIS BOOK CAN OPEN THEM.</p> : <ul className="lines">{files.map(f => <li key={f.id}><button className="line" onClick={() => setDoc(f)}><div className="grow"><b>{f.name}</b><small>{f.name !== f.kind && `${f.kind} · `}{f.type === 'application/pdf' ? 'PDF' : 'PHOTO'} · {Math.ceil(f.size / 1000)} KB</small></div><Icon n="right" /></button></li>)}</ul>}</section>
        <section className="panel"><h2>WHERE THE MONEY WENT</h2>{!mine.length ? <p className="empty">CHOOSE THIS VEHICLE WHEN YOU ADD FUEL, SERVICE OR INSURANCE, AND ITS COST SHOWS HERE.</p> : <ul className="split">{spendBy(mine, catKey).map(([k, v]) => <li key={k}><span>{catName(book, k)}</span><Money p={v} dec={false} /></li>)}</ul>}</section>
        <section className="panel span"><div className="row"><h2>SERVICE HISTORY</h2><button className="btn small" onClick={() => setServ({})}><Icon n="plus" />ADD SERVICE</button></div>
          {!hist.length ? <p className="empty">NO SERVICE ADDED YET.</p> : <ul className="lines">{hist.map((s, i) => { const t = txns.find(x => x.id === s.txn); return <li key={s.id}><button className="line" onClick={() => setServ({ s })}><time>{dayMon(s.date)}</time><div className="grow"><b>{s.work}</b><small>{[s.date.slice(0, 4), s.km !== undefined && showKm(s.km), i === 0 && s.next && `NEXT ON ${showDate(s.next)}`, i === 0 && s.nextKm && `NEXT AT ${showKm(s.nextKm)}`].filter(Boolean).join(' · ')}</small></div>{t && <Money p={-t.amount} />}</button></li>; })}</ul>}</section>
        {mine.length > 0 && <section className="panel span"><h2>ENTRIES</h2><ul className="lines">{mine.slice(0, cap).map(t => <TxnRow key={t.id} t={t} dated />)}</ul>{mine.length > cap && <button className="btn" onClick={() => setCap(cap + 50)}>SHOW MORE</button>}</section>}
      </div>
      {form && <VehicleForm {...form} onClose={() => setForm(null)} />}{serv && <ServiceForm v={sel} {...serv} onClose={() => setServ(null)} />}
      {doc === 'new' ? <DocForm v={sel} onClose={() => setDoc(null)} /> : doc && <DocView v={sel} f={doc} onClose={() => setDoc(null)} />}
    </>;
  }
  const list = vehicles(book);
  return <><header className="page-head"><h1>GARAGE</h1><button className="btn" onClick={() => setForm({})}><Icon n="plus" />ADD VEHICLE</button></header>
    {!list.length && <section className="panel first"><p className="empty">ADD YOUR CAR, BIKE OR SCOOTER TO KEEP ITS PAPERS, SERVICE DATES AND RUNNING COST IN ONE PLACE.</p></section>}
    <div className="acc-grid">{list.map(v => { const mine = due.filter(a => a.v.id === v.id); return <article key={v.id} className="acc car"><a className="acc-main" href={`#garage?id=${v.id}`}><span className="acc-name">{v.name}</span><span className="own">{v.owner}</span><strong className="num">{v.plate || v.kind}</strong>
      <small>{v.sold ? 'SOLD' : `${inr(total(inFy(spentOn(v.id, txns))), false)} SPENT THIS FINANCIAL YEAR`}</small>{mine.map(a => <small key={a.what} className={a.late ? 'late' : ''}>{a.what} {a.note}</small>)}</a>
      <div className="acc-acts"><button className="link" onClick={() => add({ type: 'EXPENSE', car: v.id })}>+ EXPENSE</button><button className="link" onClick={() => setForm({ v })}>EDIT</button></div></article>; })}</div>
    {form && <VehicleForm {...form} onClose={() => setForm(null)} />}</>;
}

function VehicleForm({ v, onClose }: { v?: Vehicle; onClose: () => void }) {
  const { book, put, say, me, dropVehicle } = useBook(); const { go } = useNav();
  const [a, setA] = useState<Partial<Vehicle>>(v ?? { kind: 'CAR', owner: book.people[me].name }); const [km, setKm] = useState(v?.km === undefined ? '' : String(v.km)); const [err, setErr] = useState(''); const [sure, setSure] = useState(false);
  const set = (p: Partial<Vehicle>) => setA({ ...a, ...p });
  const owners = [...new Set([book.people.p1.name, book.people.p2.name, ...Object.values(book.accounts).flatMap(x => x.family ?? []), ...vehicles(book).map(x => x.owner)])];
  function submit(e: FormEvent) {
    e.preventDefault(); const k = toKm(km), name = clean(a.name ?? ''); if (k === null) return setErr(KM_ERR);
    if (vehicles(book).some(x => x.id !== v?.id && x.name === name)) return setErr('ANOTHER VEHICLE ALREADY HAS THIS NAME.');
    const id = v?.id ?? newId(), live = book.garage[id];
    put(['garage', id], { id, name, plate: clean(a.plate ?? '') || undefined, kind: a.kind!, fuel: a.fuel || undefined, owner: clean(a.owner ?? ''), bought: a.bought || undefined, km: k, engine: code(a.engine), chassis: code(a.chassis), sold: a.sold || undefined, due: Object.fromEntries(Object.entries(a.due ?? {}).filter(x => x[1])),
      services: live?.services ?? {}, files: live?.files ?? {}, order: v?.order ?? Math.max(-1, ...vehicles(book).map(x => x.order)) + 1 } satisfies Vehicle);
    say(v ? 'VEHICLE UPDATED' : 'VEHICLE ADDED'); onClose(); if (!v) go(`garage?id=${id}`);
  }
  if (sure && v) return <Modal title={`DELETE ${v.name}?`} onClose={onClose}><div className="form single"><p>THIS DELETES ITS DETAILS, SERVICE HISTORY AND {Object.keys(v.files ?? {}).length} DOCUMENTS. THE MONEY ENTRIES STAY. THIS CANNOT BE UNDONE.</p>
    <div className="actions"><button className="btn" onClick={() => setSure(false)}>KEEP IT</button><button className="btn primary" onClick={() => { dropVehicle(v.id); say('VEHICLE DELETED'); onClose(); go('garage'); }}>DELETE VEHICLE</button></div></div></Modal>;
  return <Modal title={v ? 'EDIT VEHICLE' : 'ADD VEHICLE'} onClose={onClose}><form className="form" onSubmit={submit}>
    <Field label="VEHICLE NAME"><input autoFocus={!v} required maxLength={40} value={a.name ?? ''} onChange={e => set({ name: e.target.value })} placeholder="SWIFT" /></Field>
    <Field label="NUMBER PLATE"><input maxLength={15} autoComplete="off" value={a.plate ?? ''} onChange={e => set({ plate: e.target.value })} placeholder="GJ 01 AB 1234" /></Field>
    <Field label="OWNER NAME" wide hint="AS ON THE RC"><input required list="owners" maxLength={60} value={a.owner ?? ''} onChange={e => set({ owner: e.target.value })} /></Field><datalist id="owners">{owners.map(o => <option key={o} value={o} />)}</datalist>
    <Field label="TYPE"><select value={a.kind} onChange={e => set({ kind: e.target.value })}>{KINDS.map(k => <option key={k}>{k}</option>)}</select></Field>
    <Field label="FUEL"><select value={a.fuel ?? ''} onChange={e => set({ fuel: e.target.value })}><option value="">CHOOSE FUEL</option>{FUELS.map(k => <option key={k}>{k}</option>)}</select></Field>
    <Field label="BOUGHT ON"><input type="date" max={today()} value={a.bought ?? ''} onChange={e => set({ bought: e.target.value })} /></Field>
    <Field label="KM READING NOW"><input inputMode="numeric" value={km} onChange={e => setKm(e.target.value)} placeholder="OPTIONAL" /></Field>
    <Field label={a.fuel === 'ELECTRIC' ? 'MOTOR NUMBER' : 'ENGINE NUMBER'} hint="ON THE RC"><input maxLength={30} autoComplete="off" value={a.engine ?? ''} onChange={e => set({ engine: e.target.value })} placeholder="OPTIONAL" /></Field>
    <Field label="CHASSIS NUMBER" hint="ON THE RC, USUALLY 17 LETTERS AND DIGITS"><input maxLength={30} autoComplete="off" value={a.chassis ?? ''} onChange={e => set({ chassis: e.target.value })} placeholder="OPTIONAL" /></Field>
    <h3 className="wide">VALID UNTIL. LEAVE BLANK WHAT YOU DO NOT KNOW.</h3>
    {PAPERS.map(([k, l]) => <Field key={k} label={l} hint={k === 'INSURANCE' ? 'OWN DAMAGE, OR THE WHOLE POLICY' : k === 'TP' ? 'BLANK MEANS THE SAME DATE' : undefined}><input type="date" value={a.due?.[k] ?? ''} onChange={e => set({ due: { ...a.due, [k]: e.target.value } })} /></Field>)}
    {v && <label className="check wide"><input type="checkbox" checked={!!a.sold} onChange={e => set({ sold: e.target.checked })} /><span>SOLD. KEEP ITS HISTORY, BUT STOP REMINDERS</span></label>}
    {err && <p className="err wide" role="alert">{err}</p>}
    <div className="actions wide">{v && <button type="button" className="btn danger" onClick={() => setSure(true)}>DELETE</button>}<button className="btn primary">SAVE VEHICLE</button></div></form></Modal>;
}

function ServiceForm({ v, s, onClose }: { v: Vehicle; s?: Service; onClose: () => void }) {
  const { book, txns, user, put, saveTxn, say } = useBook(); const { edit } = useNav(); const bill = txns.find(t => t.id === s?.txn);
  const [a, setA] = useState<Partial<Service>>(s ?? { date: today(), work: 'REGULAR SERVICE' }); const [km, setKm] = useState(s?.km === undefined ? '' : String(s.km)); const [nextKm, setNextKm] = useState(s?.nextKm === undefined ? '' : String(s.nextKm));
  const [cost, setCost] = useState(''); const [from, setFrom] = useState(''); const [err, setErr] = useState(''); const set = (p: Partial<Service>) => setA({ ...a, ...p });
  function submit(e: FormEvent) {
    e.preventDefault(); const k = toKm(km), nk = toKm(nextKm), amount = cost.trim() ? toPaise(cost) : 0; if (k === null || nk === null) return setErr(KM_ERR);
    if (amount === null || amount < 0) return setErr('ENTER THE COST AS A NUMBER, LIKE 4500.');
    if (nk && k !== undefined && nk <= k) return setErr('THE NEXT SERVICE MUST BE AT A HIGHER KM.');
    if (a.next && a.next <= a.date!) return setErr('THE NEXT SERVICE MUST BE AFTER THIS ONE.');
    const id = s?.id ?? newId(), work = clean(a.work ?? ''); let txn = bill?.id;
    if (amount) {
      let cat = Object.values(book.categories).find(c => c.kind === 'EXPENSE' && c.name === 'VEHICLE SERVICE')?.id;
      if (!cat) { cat = newId(); put(['categories', cat], { id: cat, name: 'VEHICLE SERVICE', kind: 'EXPENSE' }); }
      txn = newId(); saveTxn({ id: txn, type: 'EXPENSE', date: a.date!, amount, from, cat, who: 'BOTH', note: work, car: v.id, by: user!.uid, at: Date.now() });
    }
    put(['garage', v.id, 'services', id], { id, date: a.date!, work, km: k, next: a.next || undefined, nextKm: nk, txn } satisfies Service); say(s ? 'SERVICE UPDATED' : 'SERVICE ADDED'); onClose();
  }
  return <Modal title={s ? 'EDIT SERVICE' : 'ADD SERVICE'} onClose={onClose}><form className="form" onSubmit={submit}>
    <Field label="WORK DONE" wide><input required maxLength={120} value={a.work ?? ''} onChange={e => set({ work: e.target.value })} /></Field>
    <Field label="DATE"><input type="date" required max={today()} value={a.date} onChange={e => set({ date: e.target.value })} /></Field>
    <Field label="KM READING"><input inputMode="numeric" value={km} onChange={e => setKm(e.target.value)} placeholder="OPTIONAL" /></Field>
    <Field label="NEXT SERVICE ON"><input type="date" value={a.next ?? ''} onChange={e => set({ next: e.target.value })} /></Field>
    <Field label="NEXT SERVICE AT KM"><input inputMode="numeric" value={nextKm} onChange={e => setNextKm(e.target.value)} placeholder="OPTIONAL" /></Field>
    {bill ? <p className="wide help">COST {inr(bill.amount)} IS IN YOUR ENTRIES.<button type="button" className="link" onClick={() => { onClose(); edit(bill); }}>OPEN THE ENTRY</button></p> : <>
      <Field label="COST" hint="ADDS AN OUTGOING ENTRY FOR YOU. LEAVE BLANK IF YOU ALREADY ADDED ONE."><input inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} placeholder="OPTIONAL" /></Field>
      {cost.trim() && <Field label="PAID FROM"><AccountSelect book={book} value={from} onChange={setFrom} kinds={['BANK', 'CASH', 'CARD']} /></Field>}</>}
    {err && <p className="err wide" role="alert">{err}</p>}
    <div className="actions wide">{s && <button type="button" className="btn danger" onClick={() => { put(['garage', v.id, 'services', s.id], undefined); say(bill ? 'SERVICE REMOVED. ITS MONEY ENTRY IS KEPT' : 'SERVICE REMOVED', () => put(['garage', v.id, 'services', s.id], s)); onClose(); }}>DELETE</button>}<button className="btn primary">SAVE SERVICE</button></div></form></Modal>;
}

function DocForm({ v, onClose }: { v: Vehicle; onClose: () => void }) {
  const { addFile, say } = useBook(); const [kind, setKind] = useState('RC'); const [name, setName] = useState(''); const [file, setFile] = useState<File>(); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!file) return setErr('CHOOSE A PHOTO OR A PDF.'); setBusy(true); setErr('');
    try { const { type, data } = await readDoc(file); addFile(v.id, { id: newId(), name: clean(name) || kind, kind, type, size: data.length, at: Date.now() }, data); say('DOCUMENT ADDED'); onClose(); }
    catch (x) { setErr((x as Error).message.toUpperCase()); setBusy(false); }
  };
  return <Modal title="ADD DOCUMENT" onClose={onClose}><form className="form" onSubmit={submit}>
    <Field label="DOCUMENT"><select value={kind} onChange={e => setKind(e.target.value)}>{DOCS.map(d => <option key={d}>{d}</option>)}</select></Field>
    <Field label="NAME"><input maxLength={40} value={name} onChange={e => setName(e.target.value)} placeholder={kind === 'RC' ? 'LIKE RC FRONT' : 'OPTIONAL'} /></Field>
    <Field label="PHOTO OR PDF" wide hint="PHOTOS ARE MADE SMALLER FOR YOU. A PDF CAN BE UP TO 0.9 MB."><input className="raw file" type="file" accept="image/*,application/pdf" onChange={e => { setFile(e.target.files?.[0]); setErr(''); }} /></Field>
    {err && <p className="err wide" role="alert">{err}</p>}<div className="actions wide"><button className="btn primary" disabled={busy}>{busy ? 'SAVING…' : 'SAVE DOCUMENT'}</button></div></form></Modal>;
}

function DocView({ v, f, onClose }: { v: Vehicle; f: FileInfo; onClose: () => void }) {
  const { readFile, dropFile, say } = useBook(); const [url, setUrl] = useState(''); const [err, setErr] = useState(''); const [sure, setSure] = useState(false); const pdf = f.type === 'application/pdf';
  useEffect(() => {
    let live = true, u = '';
    // The type is one of two we made ourselves, so a stored file can never open as a web page.
    readFile(f.id).then(d => { if (live) setUrl(u = URL.createObjectURL(new Blob([d as BlobPart], { type: pdf ? 'application/pdf' : 'image/jpeg' }))); }, () => live && setErr('COULD NOT OPEN IT. CHECK YOUR CONNECTION AND TRY AGAIN.'));
    return () => { live = false; if (u) setTimeout(() => URL.revokeObjectURL(u), 60_000); };
  }, [f.id]);
  return <Modal title={f.name} onClose={onClose}><div className="form single">
    {err ? <p className="err" role="alert">{err}</p> : !url ? <p className="help">OPENING…</p> : pdf ? <a className="btn" href={url} target="_blank" rel="noopener">OPEN PDF</a> : <img className="paper" src={url} alt={`${f.kind} OF ${v.name}`} />}
    <div className="actions">{sure ? <><button className="btn" onClick={() => setSure(false)}>KEEP IT</button><button className="btn primary" onClick={() => { dropFile(v.id, f.id); say('DOCUMENT DELETED'); onClose(); }}>DELETE FOR GOOD</button></>
      : <><button className="btn danger" onClick={() => setSure(true)}>DELETE</button>{url && <a className="btn primary" href={url} download={`${v.name}-${f.name}.${pdf ? 'pdf' : 'jpg'}`}>DOWNLOAD</a>}</>}</div></div></Modal>;
}
