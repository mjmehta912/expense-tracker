import { useMemo, useRef, useState, type FormEvent } from 'react';
import type { Account, For, Recurring, Txn, TxnType, Who } from './lib/types';
import { vehicles } from './lib/garage';
import { accWho, useBook, whoName } from './lib/store';
import { addMonths, clean, dayIn, inr, newId, showDate, showMonth, toInput, toPaise, today, ymOf } from './lib/format';
import { balance, fundsOf, isOurs, owedFor, splitEmi, toUnits, unitsFor, usable, type Due } from './lib/ledger';
import { AccountSelect, Field, Modal, Seg } from './ui';

const TYPES: [Exclude<TxnType, 'ADJUST'>, string][] = [['EXPENSE', 'OUTGOING'], ['INCOME', 'INCOMING'], ['TRANSFER', 'TRANSFER'], ['EMI', 'LOAN EMI']];
export type Draft = Partial<Txn>;

export function fromDue(d: Due): Draft {
  const { r } = d;
  return { type: r.type, date: d.date > today() ? today() : d.date, amount: d.amount, from: r.from, to: r.to, cat: r.cat, who: r.who, payee: r.name, rec: r.id, recMonth: d.ym, lot: r.fund && r.to ? { acc: r.to, fund: r.fund, units: 0 } : undefined };
}
const spends = (t?: TxnType) => t === 'EXPENSE' || t === 'EMI';
/** FAMILY and HOME only make sense for money spent. */
const whoFor = (w: For, t?: TxnType): For => (!spends(t) && (w === 'FAMILY' || w === 'HOME') ? 'BOTH' : w);
const WhoSeg = ({ value, set, type }: { value: For; set: (w: For) => void; type?: TxnType }) => {
  const { book } = useBook();
  return <Seg label="WHO" wrap value={whoFor(value, type)} onChange={set} options={(['p1', 'p2', 'BOTH', ...(spends(type) ? ['FAMILY', 'HOME'] : [])] as For[]).map(w => [w, whoName(book, w)])} />;
};

export function EntryForm({ draft, old, onClose }: { draft: Draft; old?: Txn; onClose: () => void }) {
  const { book, txns, user, saveTxn, removeTxn, put, say } = useBook();
  const live = (id?: string | null) => (id && book.accounts[id] ? id : undefined);
  const last = live(localStorage.getItem('lastAccount'));
  const [type, setType] = useState<TxnType>(draft.type ?? 'EXPENSE');
  const [amt, setAmt] = useState(toInput(draft.amount));
  const [date, setDate] = useState(draft.date ?? today());
  const [from, setFrom] = useState(live(draft.from) ?? (!draft.type || draft.type === 'EXPENSE' ? last : undefined));
  const [to, setTo] = useState(live(draft.to));
  const [cat, setCat] = useState(book.categories[draft.cat ?? '']?.name ?? '');
  const [payee, setPayee] = useState(draft.payee ?? '');
  const [note, setNote] = useState(draft.note ?? '');
  const [who, setWho] = useState<For>(draft.who ?? 'BOTH');
  const [car, setCar] = useState(draft.car ?? ''); const cars = vehicles(book).filter(v => !v.sold || v.id === car);
  const [prin, setPrin] = useState(old ? toInput(old.principal) : '');
  const [fund, setFund] = useState(() => { const l = draft.lot; return !l ? undefined : book.accounts[l.acc]?.funds?.[l.fund] ? l.fund : 'NONE'; });
  const [units, setUnits] = useState(draft.lot?.units && !draft.lot.est && !draft.lot.px ? String(draft.lot.units) : '');
  const [err, setErr] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);
  const amount = toPaise(amt), kind = type === 'INCOME' ? 'INCOME' : 'EXPENSE';
  const known = useMemo(() => { const m = new Map<string, string>(); for (const t of txns) if (t.payee && !m.has(t.payee)) m.set(t.payee, t.cat ?? ''); return m; }, [txns]);
  const cats = Object.values(book.categories).filter(c => c.kind === kind && !c.hidden).sort((a, b) => a.name.localeCompare(b.name));
  const loan = type === 'EMI' && to ? book.accounts[to] : undefined;
  const auto = loan && amount ? splitEmi(-balance(loan, txns.filter(t => t.id !== old?.id), date), loan.rate ?? 0, amount) : undefined;
  // The account whose fund list this entry touches. The receiving side wins when both have one.
  const fundAcc = [type === 'EXPENSE' ? undefined : to, type === 'INCOME' || type === 'ADJUST' ? undefined : from].map(id => (id ? book.accounts[id] : undefined)).find(a => a && fundsOf(a).length);
  // A family member's shares can be bought or sold without any bank account in this book.
  const alone = (id?: string) => !!id && !!book.accounts[id]?.family && book.accounts[id].kind === 'INVEST', family = !isOurs(book, { from: type === 'INCOME' ? undefined : from, to: type === 'EXPENSE' ? undefined : to });
  const funds = fundAcc ? fundsOf(fundAcc) : [], before = !!old && old.at <= (fundAcc?.fundsAt ?? 0);
  const chosen = before && fund === 'NONE' ? '' : fund === 'NONE' || funds.some(f => f.id === fund) ? fund! : fund === undefined && !old && funds.length === 1 ? funds[0].id : '';
  const picked = funds.find(f => f.id === chosen), buys = fundAcc?.id === to, share = !!picked?.isin, thing = fundAcc?.sub === 'STOCKS' ? 'SHARES' : 'UNITS';
  // Units the app worked out stay as they are until the amount, date or fund changes.
  const kept = old?.lot?.px && old.lot.fund === chosen && old.amount === amount && old.date === date ? old.lot : undefined;
  const about = picked && !share && amount ? kept?.units ?? unitsFor(amount, picked.px.nav, buys) : undefined;
  // Only a reminder: the bank allows going under, usually for a fee.
  const payer = from ? book.accounts[from] : undefined, room = payer?.kind === 'BANK' && payer.min ? usable(payer, txns.filter(t => t.id !== old?.id), today()) : undefined;
  const roomHint = room === undefined ? undefined : amount && amount > room ? <span className="late">{`GOES ${inr(amount - room)} BELOW THE MINIMUM BALANCE`}</span> : `USABLE ${inr(Math.max(0, room))}`;
  const types = TYPES.filter(([t]) => t !== 'EMI' || type === 'EMI' || Object.values(book.accounts).some(a => a.kind === 'LOAN'));

  function pickType(t: TxnType) {
    if (t === type) return;
    // Keep the chosen account when switching between incoming and outgoing.
    const one = type === 'INCOME' ? to : from;
    setType(t); setCat(''); setErr(''); setFrom(t === 'INCOME' ? undefined : one ?? last); setTo(t === 'INCOME' ? one ?? last : undefined);
  }
  function payeeDone(v: string) { const c = book.categories[known.get(clean(v)) ?? '']; if (!cat && c?.kind === kind) setCat(c.name); }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const again = (e.nativeEvent as SubmitEvent).submitter?.dataset.again;
    if (type === 'ADJUST') {
      if (!amount) return setErr('ENTER AN AMOUNT. USE A MINUS SIGN TO REDUCE THE BALANCE.');
    } else if (!amount || amount <= 0) return setErr('ENTER AN AMOUNT MORE THAN ZERO. YOU CAN ADD LIKE 120+45.');
    if (type === 'TRANSFER' && from === to) return setErr('CHOOSE TWO DIFFERENT ACCOUNTS.');
    const principal = type === 'EMI' ? (prin ? toPaise(prin) : auto?.principal) : undefined;
    if (type === 'EMI' && (principal === null || principal === undefined || principal < 0 || principal > amount)) return setErr('THE LOAN PART MUST BE BETWEEN ZERO AND THE EMI AMOUNT.');
    const bought = picked ? (units ? toUnits(units) : about) : 0;
    if (picked && !bought) return setErr(share ? 'ENTER HOW MANY SHARES, LIKE 10.' : 'ENTER THE UNITS AS A NUMBER, LIKE 51.955.');
    const all = Object.values(book.categories), name = clean(cat);
    let catId = type === 'EMI' ? all.find(c => c.name === 'LOAN EMI')?.id : undefined;
    if (name && (type === 'EXPENSE' || type === 'INCOME')) {
      catId = all.find(c => c.name === name && c.kind === kind)?.id;
      if (!catId) { catId = newId(); put(['categories', catId], { id: catId, name, kind }); }
    }
    const t: Txn = {
      id: old?.id ?? newId(), type, date, amount, who: whoFor(who, type), by: old?.by ?? user!.uid, at: old?.at ?? Date.now(),
      from: type === 'INCOME' || type === 'ADJUST' ? undefined : from || undefined, to: type === 'EXPENSE' ? undefined : to || undefined, cat: catId,
      payee: clean(payee) || undefined, note: clean(note) || undefined, principal: principal ?? undefined, lot: fundAcc && chosen ? kept && !units ? kept : { acc: fundAcc.id, fund: chosen, units: bought ?? 0, est: (picked && !units) || undefined } : undefined, rec: draft.rec, recMonth: draft.recMonth, car: (spends(type) && car) || undefined,
    };
    const used = type === 'INCOME' ? to : from; if (used && !book.accounts[used]?.family) localStorage.setItem('lastAccount', used);
    saveTxn(t, old); say(old ? 'ENTRY UPDATED' : `SAVED ${inr(amount)}`);
    if (again) { setAmt(''); setUnits(''); setPayee(''); setNote(''); setCat(''); setErr(''); amountRef.current?.focus(); } else onClose();
  }
  return (
    <Modal title={old ? 'EDIT ENTRY' : 'NEW ENTRY'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        {type !== 'ADJUST' && <Seg label="TYPE" value={type} options={types} onChange={pickType} />}
        <Field label="AMOUNT" wide><div className="bigamt"><b>₹</b><input ref={amountRef} autoFocus inputMode={type === 'ADJUST' ? 'text' : 'decimal'} value={amt} onChange={e => setAmt(e.target.value)} placeholder="0" required aria-label="AMOUNT" /></div></Field>
        {type === 'EXPENSE' && <Field label="ACCOUNT" hint={roomHint}><AccountSelect book={book} value={from} onChange={setFrom} /></Field>}
        {(type === 'INCOME' || type === 'ADJUST') && <Field label="ACCOUNT"><AccountSelect book={book} value={to} onChange={setTo} /></Field>}
        {(type === 'EXPENSE' || type === 'INCOME') && <>
          <Field label="DATE"><input type="date" required value={date} onChange={e => e.target.value && setDate(e.target.value)} /></Field>
          <Field label={type === 'EXPENSE' ? 'PAID TO' : 'RECEIVED FROM'}><input list="payees" value={payee} onChange={e => setPayee(e.target.value)} onBlur={e => payeeDone(e.target.value)} placeholder="OPTIONAL" maxLength={60} /></Field>
          <Field label="CATEGORY" hint="PICK ONE OR TYPE YOUR OWN"><input list="cats" value={cat} onChange={e => setCat(e.target.value)} maxLength={40} placeholder={type === 'EXPENSE' ? 'FOOD' : 'SALARY'} /></Field>
        </>}
        {type === 'TRANSFER' && <>
          <Field label="FROM" hint={roomHint}><AccountSelect book={book} value={from} onChange={setFrom} required={!alone(to)} empty={alone(to) ? 'NO BANK ACCOUNT' : undefined} /></Field>
          <Field label="TO" hint={to && { CARD: 'CREDIT CARD BILL PAYMENT', INVEST: 'MONEY INVESTED', LOAN: 'EXTRA LOAN REPAYMENT', BANK: '', CASH: '' }[book.accounts[to].kind]}><AccountSelect book={book} value={to} onChange={setTo} required={!alone(from)} empty={alone(from) ? 'NO BANK ACCOUNT' : undefined} /></Field>
          <p className="wide help">FOR CARD BILLS, INVESTING, CASH WITHDRAWALS AND MONEY BETWEEN YOUR ACCOUNTS. ONE ENTRY UPDATES BOTH, AND IT IS NOT COUNTED AS INCOME OR EXPENSE.</p>
        </>}
        {type === 'EMI' && <>
          <Field label="PAID FROM" hint={roomHint}><AccountSelect book={book} value={from} onChange={setFrom} kinds={['BANK', 'CASH', 'CARD']} /></Field>
          <Field label="LOAN"><AccountSelect book={book} value={to} onChange={setTo} kinds={['LOAN']} empty="CHOOSE LOAN" /></Field>
          <Field label="PART THAT REDUCES THE LOAN" wide hint={auto && `INTEREST THIS MONTH IS ABOUT ${inr(auto.interest)}. LEAVE BLANK TO USE ${inr(auto.principal)}.`}><input inputMode="decimal" value={prin} onChange={e => setPrin(e.target.value)} placeholder={auto ? toInput(auto.principal) : 'WORKED OUT FOR YOU'} /></Field>
        </>}
        {fundAcc && <><Field label={thing === 'SHARES' ? 'SHARE' : 'FUND'} wide><select value={chosen} onChange={e => { setFund(e.target.value); setUnits(''); }}><option value="">{before ? `ALREADY IN YOUR ${thing}` : 'CHOOSE LATER'}</option>{funds.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}{!before && <option value="NONE">ALREADY IN THE {thing} I TYPED</option>}</select></Field>
          {picked && <Field label={`${thing} ${buys ? 'BOUGHT' : 'SOLD'}`} hint={share ? `${amount && toUnits(units) ? `${inr(Math.round(Math.abs(amount) / toUnits(units)!))} EACH. ` : ''}LAST PRICE ${inr(Math.round(picked.px.nav * 100))}` : kept ? `${kept.units} FROM THE NAV OF ${showDate(kept.px!.date)}. TYPE THE FIGURE FROM YOUR STATEMENT IF IT DIFFERS.` : about ? `ABOUT ${about} FOR NOW. LEAVE BLANK AND IT IS SET RIGHT WHEN THE NAV FOR THIS DATE IS OUT.` : undefined}><input inputMode="decimal" value={units} onChange={e => setUnits(e.target.value)} placeholder={about ? String(about) : '0'} /></Field>}</>}
        {type !== 'EXPENSE' && type !== 'INCOME' && <Field label="DATE"><input type="date" required value={date} onChange={e => e.target.value && setDate(e.target.value)} /></Field>}
        <Field label="NOTE" wide={type === 'EXPENSE' || type === 'INCOME'}><input value={note} onChange={e => setNote(e.target.value)} maxLength={200} placeholder="OPTIONAL" /></Field>
        {type !== 'ADJUST' && !family && <div className="field wide"><span>{spends(type) ? 'SPENT FOR' : 'WHOSE'}</span><WhoSeg type={type} value={who} set={setWho} /></div>}
        {spends(type) && !family && cars.length > 0 && <Field label="VEHICLE" wide><select value={car} onChange={e => setCar(e.target.value)}><option value="">NOT FOR A VEHICLE</option>{cars.map(v => <option key={v.id} value={v.id}>{v.name}{v.plate ? ` · ${v.plate}` : ''}</option>)}</select></Field>}
        <datalist id="payees">{[...known.keys()].slice(0, 300).map(p => <option key={p} value={p} />)}</datalist>
        <datalist id="cats">{cats.map(c => <option key={c.id} value={c.name} />)}</datalist>
        {err && <p className="err wide" role="alert">{err}</p>}
        <div className="actions wide">
          {old ? <button type="button" className="btn danger" onClick={() => { removeTxn(old); onClose(); }}>DELETE</button> : !draft.rec && <button className="btn" data-again="1">SAVE & ADD ANOTHER</button>}
          <button className="btn primary">{old ? 'SAVE CHANGES' : 'SAVE'}</button>
        </div>
        {old && <p className="wide help">ADDED BY {old.by === book.people.p2.uid ? book.people.p2.name : book.people.p1.name}</p>}
      </form>
    </Modal>
  );
}

/** The type list people see. Several investment types share one way of counting. */
export const ACC_TYPES: { label: string; kind: Account['kind']; sub?: string; eg: string }[] = [
  { label: 'BANK', kind: 'BANK', eg: 'HDFC SAVINGS' }, { label: 'CASH', kind: 'CASH', eg: 'CASH AT HOME' }, { label: 'CREDIT CARD', kind: 'CARD', eg: 'HDFC CREDIT CARD' },
  { label: 'STOCKS', kind: 'INVEST', sub: 'STOCKS', eg: 'KOTAK NEO' }, { label: 'MUTUAL FUND', kind: 'INVEST', sub: 'MUTUAL FUND', eg: 'PARAG PARIKH FLEXI CAP' }, { label: 'OTHER INVESTMENT', kind: 'INVEST', sub: 'OTHER INVESTMENT', eg: 'FIXED DEPOSIT' },
  { label: 'LOAN', kind: 'LOAN', eg: 'HOME LOAN' }];
export const typeLabel = (a: Account) => ACC_TYPES.find(t => t.kind === a.kind && t.sub === a.sub)?.label ?? 'INVESTMENT';

export function AccountForm({ acc, onClose, onDeleted }: { acc?: Account; onClose: () => void; onDeleted?: () => void }) {
  const { book, txns, user, saveTxn, put, dropAccount, say, me } = useBook();
  const [a, setA] = useState<Partial<Account>>(acc ? { ...acc, sub: acc.kind === 'INVEST' ? acc.sub ?? 'OTHER INVESTMENT' : undefined } : { kind: 'BANK', owner: me, openingDate: '' });
  const now = acc ? balance(acc, txns, today()) : 0;
  const [open, setOpen] = useState(acc ? toInput(acc.kind === 'CARD' || acc.kind === 'LOAN' ? -acc.opening : acc.kind === 'INVEST' ? acc.cost ?? acc.opening : acc.opening) : '');
  const [worth, setWorth] = useState(acc?.kind === 'INVEST' ? toInput(now) : ''); const [limit, setLimit] = useState(toInput(acc?.limit)); const [min, setMin] = useState(toInput(acc?.min));
  const [err, setErr] = useState(''); const [sure, setSure] = useState(false);
  const set = (p: Partial<Account>) => setA({ ...a, ...p });
  const [emi, setEmi] = useState(''); const [left, setLeft] = useState(''); const [next, setNext] = useState(''); const [pay, setPay] = useState<string>();
  const plan = a.kind === 'LOAN' && !Object.values(book.recurring).some(r => r.type === 'EMI' && r.to === acc?.id);
  const emiP = plan && emi ? toPaise(emi) : undefined, n = /^\d{1,3}$/.test(left) ? +left : 0;
  const worked = emiP && emiP > 0 && n > 0 ? owedFor(emiP, n, a.rate ?? 0) : undefined;
  const debt = a.kind === 'CARD' || a.kind === 'LOAN', T = ACC_TYPES.find(t => t.kind === a.kind && t.sub === a.sub) ?? ACC_TYPES[0];
  const listed = !!acc && fundsOf(acc).length > 0;   // its funds hold the figures
  const uses = acc ? txns.filter(t => t.from === acc.id || t.to === acc.id).length : 0;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (plan && (emi || left || next) && !(worked && next)) return setErr('FILL IN THE EMI AMOUNT, EMIS LEFT AND NEXT EMI DATE, OR LEAVE ALL THREE BLANK.');
    const o = a.kind === 'LOAN' && !open && worked ? worked : toPaise(open || '0'), l = limit ? toPaise(limit) : undefined, m = min ? toPaise(min) : undefined, w = worth ? toPaise(worth) : undefined, k = a.kind!;
    if (o === null || l === null || w === null || m === null || (m ?? 0) < 0) return setErr('ENTER AMOUNTS AS NUMBERS, LIKE 12500 OR 12500.50.');
    const name = clean(a.name ?? '');
    if (Object.values(book.accounts).some(x => x.id !== acc?.id && x.name === name)) return setErr('ANOTHER ACCOUNT ALREADY HAS THIS NAME.');
    const id = acc?.id ?? newId();
    const v: Account = { id, name, kind: k, sub: a.sub, owner: a.owner!, opening: debt ? -o : o, openingDate: a.openingDate ?? '', family: a.family === undefined ? undefined : clean(a.family), order: acc?.order ?? Math.max(-1, ...Object.values(book.accounts).map(x => x.order)) + 1, closed: a.closed || undefined };
    if (k === 'INVEST' && acc?.funds) { const live = book.accounts[acc.id] ?? acc; v.funds = live.funds; v.fundsAt = live.fundsAt; }
    if (listed) { v.cost = acc.cost; v.opening = acc.opening; }
    else if (k === 'INVEST') { v.cost = o; if (acc?.kind === 'INVEST') v.opening = o + acc.opening - (acc.cost ?? acc.opening); }
    if (k === 'CARD') Object.assign(v, { limit: l, stmtDay: a.stmtDay, dueDay: a.dueDay });
    if (k === 'BANK') v.min = m || undefined;
    if (k === 'LOAN') v.rate = a.rate ?? 0;
    put(['accounts', id], v);
    if (plan && worked && next) {
      const rid = newId();
      put(['recurring', rid], { id: rid, name: `${name} EMI`, type: 'EMI', amount: emiP, day: +next.slice(8), start: ymOf(next), end: addMonths(ymOf(next), n - 1), from: pay || undefined, to: id, who: v.owner });
    }
    // A new market value is kept as a dated entry, so past values stay in the history.
    const diff = k === 'INVEST' && !listed && w !== undefined && (!acc || worth !== toInput(now)) ? w - balance(v, txns, today()) : 0;
    if (diff) saveTxn({ id: newId(), type: 'ADJUST', date: today(), amount: diff, to: id, who: v.owner, by: user!.uid, at: Date.now(), note: 'VALUE UPDATED' });
    say(acc ? 'ACCOUNT UPDATED' : 'ACCOUNT ADDED'); onClose();
  }
  if (sure && acc) return (
    <Modal title={`DELETE ${acc.name}?`} onClose={onClose}>
      <div className="form single"><p>{uses ? `THIS ALSO DELETES ITS ${uses} ${uses === 1 ? 'ENTRY' : 'ENTRIES'}. TRANSFERS KEEP THE OTHER ACCOUNT'S BALANCE AS IT IS.` : 'IT HAS NO ENTRIES.'} THIS CANNOT BE UNDONE.</p>
        <div className="actions"><button className="btn" onClick={() => setSure(false)}>KEEP IT</button><button className="btn primary" onClick={() => { dropAccount(acc.id); say('ACCOUNT DELETED'); onClose(); onDeleted?.(); }}>DELETE ACCOUNT</button></div></div>
    </Modal>);
  return (
    <Modal title={acc ? 'EDIT ACCOUNT' : 'ADD ACCOUNT'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="ACCOUNT NAME" wide><input autoFocus={!acc} required maxLength={60} value={a.name ?? ''} onChange={e => set({ name: e.target.value })} placeholder={T.eg} /></Field>
        <Field label="TYPE" wide={listed} hint={listed && 'FIXED WHILE IT HAS A LIST OF FUNDS OR SHARES. THE FIGURES ARE ON THE ACCOUNT PAGE.'}><select disabled={listed} value={T.label} onChange={e => { const t = ACC_TYPES.find(x => x.label === e.target.value)!; set({ kind: t.kind, sub: t.sub }); }}>{ACC_TYPES.map(t => <option key={t.label}>{t.label}</option>)}</select></Field>
        {a.kind !== 'LOAN' && !listed && <Field label={debt ? 'AMOUNT OWED NOW' : a.kind === 'INVEST' ? 'AMOUNT ALREADY INVESTED' : 'STARTING BALANCE'}><input inputMode="decimal" value={open} onChange={e => setOpen(e.target.value)} placeholder="0" /></Field>}
        {a.kind === 'INVEST' && !listed && <Field label="CURRENT VALUE" hint="WHAT IT IS WORTH TODAY. UPDATE IT WHENEVER YOU LIKE." wide><input inputMode="decimal" value={worth} onChange={e => setWorth(e.target.value)} placeholder="SAME AS INVESTED" /></Field>}
        {a.kind === 'BANK' && <Field label="MINIMUM BALANCE" wide hint="WHAT THE BANK ASKS YOU TO KEEP. THE REST SHOWS AS USABLE."><input inputMode="decimal" value={min} onChange={e => setMin(e.target.value)} placeholder="OPTIONAL, LIKE 10000" /></Field>}
        {a.kind === 'CARD' && <>
          <Field label="CREDIT LIMIT" wide><input inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value)} placeholder="OPTIONAL" /></Field>
          <Field label="STATEMENT DAY" hint="LEAVE BLANK IF YOU DO NOT KNOW IT YET"><input type="number" min={1} max={31} placeholder="OPTIONAL" value={a.stmtDay ?? ''} onChange={e => set({ stmtDay: +e.target.value || undefined })} /></Field>
          <Field label="PAYMENT DUE DAY"><input type="number" min={1} max={31} placeholder="OPTIONAL" value={a.dueDay ?? ''} onChange={e => set({ dueDay: +e.target.value || undefined })} /></Field>
        </>}
        {a.kind === 'LOAN' && plan && <>
          <p className="wide help">ONLY ENTER WHAT IS LEFT. EMIS YOU HAVE ALREADY PAID ARE NOT NEEDED.</p>
          <Field label="EMI AMOUNT"><input inputMode="decimal" value={emi} onChange={e => setEmi(e.target.value)} placeholder="10000" /></Field>
          <Field label="EMIS LEFT TO PAY"><input inputMode="numeric" maxLength={3} value={left} onChange={e => setLeft(e.target.value.trim())} placeholder="5" /></Field>
          <Field label="NEXT EMI DATE" hint={next && n > 0 && `LAST EMI IN ${showMonth(addMonths(ymOf(next), n - 1))}`}><input type="date" value={next} onChange={e => setNext(e.target.value)} /></Field>
          <Field label="USUALLY PAID FROM"><AccountSelect book={book} value={pay} onChange={setPay} kinds={['BANK', 'CASH', 'CARD']} required={false} empty="CHOOSE LATER" /></Field>
        </>}
        {a.kind === 'LOAN' && <Field label="AMOUNT OWED NOW" hint={plan ? worked ? `LEAVE BLANK TO USE ${inr(worked)}, OR TYPE THE FIGURE FROM YOUR BANK` : 'WORKED OUT FROM THE EMIS IF LEFT BLANK' : 'WHEN YOU ADDED THE LOAN'}><input inputMode="decimal" value={open} onChange={e => setOpen(e.target.value)} placeholder={worked ? toInput(worked) : '0'} /></Field>}
        {a.kind === 'LOAN' && <Field label="INTEREST % PER YEAR" hint="0 FOR A NO COST EMI"><input type="number" min={0} max={60} step="0.01" placeholder="0" value={a.rate ?? ''} onChange={e => set({ rate: e.target.value === '' ? undefined : +e.target.value })} /></Field>}
        <div className="field wide"><span>WHOSE</span><Seg label="WHO" value={a.family === undefined ? a.owner! : 'FAMILY'} onChange={w => set(w === 'FAMILY' ? { family: '' } : { owner: w, family: undefined })} options={[...(['p1', 'p2', 'BOTH'] as Who[]).map((w): [Who | 'FAMILY', string] => [w, whoName(book, w)]), ['FAMILY', 'FAMILY']]} /></div>
        {a.family !== undefined && <Field label="FAMILY MEMBER" wide hint="ONLY FOR VIEWING: KEPT OUT OF YOUR NET WORTH, INCOME AND SPENDING. BOTH LOGINS CAN SEE IT."><input required maxLength={20} list="family" value={a.family} onChange={e => set({ family: e.target.value })} placeholder="DAD" /><datalist id="family">{[...new Set(Object.values(book.accounts).flatMap(x => x.family ?? []))].map(x => <option key={x} value={x} />)}</datalist></Field>}
        <Field label="START DATE (OPTIONAL)" hint="ENTRIES BEFORE THIS DATE WILL NOT CHANGE THE BALANCE. BLANK COUNTS EVERY ENTRY." wide><input type="date" value={a.openingDate ?? ''} onChange={e => set({ openingDate: e.target.value })} /></Field>
        {acc && <label className="check wide"><input type="checkbox" checked={!!a.closed} onChange={e => set({ closed: e.target.checked })} />CLOSED: KEEP THE HISTORY, HIDE IT FROM NEW ENTRIES</label>}
        {err && <p className="err wide" role="alert">{err}</p>}
        <div className="actions wide">{acc && <button type="button" className="btn danger" onClick={() => setSure(true)}>DELETE</button>}<button className="btn primary">SAVE ACCOUNT</button></div>
      </form>
    </Modal>
  );
}

/** Match the book to what the bank or broker app shows. */
export function ActualForm({ acc, onClose }: { acc: Account; onClose: () => void }) {
  const { book, txns, user, saveTxn, say } = useBook();
  const debt = acc.kind === 'CARD' || acc.kind === 'LOAN', now = balance(acc, txns, today());
  const [v, setV] = useState(''); const p = toPaise(v), diff = p === null ? null : (debt ? -p : p) - now;
  return (
    <Modal title={acc.kind === 'INVEST' ? 'UPDATE VALUE' : 'SET ACTUAL BALANCE'} onClose={onClose}>
      <form className="form" onSubmit={e => {
        e.preventDefault(); if (diff === null) return;
        if (diff) saveTxn({ id: newId(), type: 'ADJUST', date: today(), amount: diff, to: acc.id, who: acc.owner, by: user!.uid, at: Date.now(), note: acc.kind === 'INVEST' ? 'VALUE UPDATED' : 'BALANCE CORRECTED' });
        say(diff ? 'BALANCE UPDATED' : 'ALREADY CORRECT'); onClose();
      }}>
        <p className="wide help">{acc.name} · {accWho(book, acc)} SHOWS {inr(debt ? -now : now)} IN THIS BOOK.</p>
        <Field label={debt ? 'ACTUAL AMOUNT OWED TODAY' : 'ACTUAL FIGURE TODAY'} wide hint={diff ? `DIFFERENCE ${inr(diff)}` : undefined}><input autoFocus required inputMode="decimal" value={v} onChange={e => setV(e.target.value)} /></Field>
        <div className="actions wide"><button className="btn primary" disabled={diff === null}>UPDATE</button></div>
      </form>
    </Modal>
  );
}

export const EVERY: Record<number, string> = { 1: 'EVERY MONTH', 3: 'EVERY 3 MONTHS', 6: 'EVERY 6 MONTHS', 12: 'EVERY YEAR' };
export function RecurringForm({ rec, onClose }: { rec?: Recurring; onClose: () => void }) {
  const { book, put, say, me } = useBook();
  const [r, setR] = useState<Partial<Recurring>>(rec ?? { type: 'EXPENSE', day: 5, start: ymOf(today()), who: me });
  const [amt, setAmt] = useState(toInput(rec?.amount)); const [err, setErr] = useState('');
  const set = (p: Partial<Recurring>) => setR({ ...r, ...p });
  const funds = r.type === 'TRANSFER' && r.to && book.accounts[r.to] ? fundsOf(book.accounts[r.to]) : [];
  const alone = r.type === 'TRANSFER' && !!book.accounts[r.to ?? '']?.family && book.accounts[r.to!].kind === 'INVEST';
  const inc = r.type === 'INCOME', withCat = r.type === 'EXPENSE' || inc;
  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = toPaise(amt);
    if (!amount || amount <= 0) return setErr('ENTER AN AMOUNT MORE THAN ZERO.');
    if (r.type === 'TRANSFER' && r.from === r.to) return setErr('CHOOSE TWO DIFFERENT ACCOUNTS.');
    if (r.end && r.end < r.start!) return setErr('THE LAST MONTH IS BEFORE THE FIRST MONTH.');
    const id = rec?.id ?? newId();
    put(['recurring', id], { id, name: clean(r.name!), type: r.type, amount, day: r.day, every: r.every && r.every > 1 ? r.every : undefined, start: r.start, end: r.end || undefined, who: whoFor(r.who!, r.type), skips: r.skips,
      from: inc ? undefined : r.from || undefined, to: r.type === 'EXPENSE' ? undefined : r.to, cat: withCat ? r.cat : undefined, fund: funds.some(f => f.id === r.fund) ? r.fund : undefined });
    say('SAVED'); onClose();
  }
  return (
    <Modal title={rec ? 'EDIT REPEATING ITEM' : 'NEW REPEATING ITEM'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Seg label="TYPE" value={r.type!} onChange={type => set({ type, cat: undefined, to: undefined })} options={[['EXPENSE', 'BILL'], ['EMI', 'LOAN EMI'], ['TRANSFER', 'SIP / MOVE'], ['INCOME', 'SALARY']]} />
        <Field label="NAME"><input required maxLength={60} value={r.name ?? ''} onChange={e => set({ name: e.target.value })} /></Field>
        <Field label="AMOUNT"><input required inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} /></Field>
        {!inc && <Field label="USUALLY PAID FROM" hint="YOU CAN CHANGE THIS EACH MONTH"><AccountSelect book={book} value={r.from} onChange={from => set({ from })} kinds={['BANK', 'CASH', 'CARD', 'INVEST']} required={!alone} empty={alone ? 'NO BANK ACCOUNT' : undefined} /></Field>}
        {r.type !== 'EXPENSE' && <Field label={r.type === 'EMI' ? 'LOAN' : inc ? 'RECEIVED IN' : 'TO'}><AccountSelect book={book} value={r.to} onChange={to => set({ to })} kinds={r.type === 'EMI' ? ['LOAN'] : inc ? ['BANK', 'CASH'] : undefined} /></Field>}
        {funds.length > 0 && <Field label={funds[0].isin ? 'SHARE' : 'FUND'} wide><select value={r.fund ?? ''} onChange={e => set({ fund: e.target.value })}><option value="">CHOOSE EACH TIME</option>{funds.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>}
        {withCat && <Field label="CATEGORY"><select required value={r.cat ?? ''} onChange={e => set({ cat: e.target.value })}><option value="">CHOOSE CATEGORY</option>{Object.values(book.categories).filter(c => c.kind === r.type && !c.hidden).sort((a, b) => a.name.localeCompare(b.name)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
        <Field label="REPEATS"><select value={r.every ?? 1} onChange={e => set({ every: +e.target.value })}>{Object.entries(EVERY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="DAY OF MONTH"><select value={r.day} onChange={e => set({ day: +e.target.value })}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}<option value={0}>LAST DAY</option></select></Field>
        <Field label="FIRST MONTH" hint={(r.every ?? 1) > 1 && r.start && `THEN ${showMonth(addMonths(r.start, r.every!))}, ${showMonth(addMonths(r.start, r.every! * 2))}`}><input type="month" required value={r.start} onChange={e => set({ start: e.target.value })} /></Field>
        <Field label="LAST MONTH" hint="LEAVE BLANK IF IT NEVER ENDS"><input type="month" value={r.end ?? ''} onChange={e => set({ end: e.target.value })} /></Field>
        <div className="field wide"><span>{spends(r.type) ? 'SPENT FOR' : 'WHOSE'}</span><WhoSeg type={r.type} value={r.who!} set={who => set({ who })} /></div>
        {err && <p className="err wide" role="alert">{err}</p>}
        <div className="actions wide">
          {rec && <button type="button" className="btn danger" onClick={() => { put(['recurring', rec.id], undefined); say('REMOVED. PAST ENTRIES ARE KEPT', () => put(['recurring', rec.id], rec)); onClose(); }}>DELETE</button>}
          <button className="btn primary">SAVE</button>
        </div>
      </form>
    </Modal>
  );
}
export const monthDay = (r: Recurring) => (r.day === 0 ? 'LAST DAY' : `DAY ${dayIn('2026-01', r.day).slice(8)}`);
