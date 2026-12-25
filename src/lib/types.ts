export type Kind = 'BANK' | 'CASH' | 'CARD' | 'INVEST' | 'LOAN';
export type TxnType = 'EXPENSE' | 'INCOME' | 'TRANSFER' | 'EMI' | 'ADJUST';
export type Who = 'p1' | 'p2' | 'BOTH';
/** Money spent can also be for the wider family or the house itself. Accounts and income only have a Who. */
export type For = Who | 'FAMILY' | 'HOME';

/** All money is whole paise. Money owed (cards, loans) is a negative balance. */
export interface Account {
  id: string; name: string; kind: Kind; owner: Who;
  opening: number;
  openingDate: string;                 // '' = every entry counts
  sub?: string;                        // INVEST: STOCKS, MUTUAL FUND, OTHER INVESTMENT
  cost?: number;                       // INVEST: amount put in up to the opening date
  funds?: Record<string, Fund>; fundsAt?: number;     // INVEST: when any fund is listed, the list is the value
  min?: number;                        // BANK: balance the bank asks you to keep
  limit?: number; stmtDay?: number; dueDay?: number;   // CARD
  rate?: number;                       // LOAN: yearly interest %
  family?: string;                     // DAD, MOM: tracked, but outside our net worth, income and spending
  closed?: boolean; order: number;
}
/** Units and cost already held when listed. Later buying and selling comes from entries that carry a lot. */
/** A mutual fund has its AMFI code, a share its ISIN. */
export interface Fund { id: string; code?: number; isin?: string; name: string; units: number; cost: number; px: { nav: number; date: string; prev?: number } }
/** Which fund an entry bought or sold. A fund that no longer exists means it is already in the listed units. */
export interface Lot {
  acc: string; fund: string; units: number;
  est?: boolean;                       // units guessed from the last NAV, to be set right once the day's NAV is out
  px?: { nav: number; date: string };  // the NAV the app worked the units out from; missing when you typed them
}
export interface Category { id: string; name: string; kind: 'EXPENSE' | 'INCOME'; hidden?: boolean }
export interface Txn {
  id: string; type: TxnType; date: string; amount: number;
  from?: string; to?: string; cat?: string; payee?: string; note?: string; who: For;
  principal?: number;                  // EMI: part that reduces the loan
  lot?: Lot;
  car?: string;                        // vehicle it was spent on
  rec?: string; recMonth?: string;     // which bill, and which month of it, this settles
  by: string; at: number;
}
/** TP: third party cover, only when it ends on another day than INSURANCE. */
export type Paper = 'INSURANCE' | 'TP' | 'PUC' | 'FITNESS' | 'TAX';
export interface Vehicle {
  id: string; name: string; plate?: string; kind: string; fuel?: string; owner: string; bought?: string; km?: number; engine?: string; chassis?: string;
  due?: Partial<Record<Paper, string>>;                // last valid day
  services?: Record<string, Service>; files?: Record<string, FileInfo>;
  sold?: boolean; order: number;
}
export interface Service { id: string; date: string; work: string; km?: number; next?: string; nextKm?: number; txn?: string }
/** The file itself is a document of its own, read only when opened. */
export interface FileInfo { id: string; name: string; kind: string; type: string; size: number; at: number }
export interface Recurring {
  id: string; name: string; type: Exclude<TxnType, 'ADJUST'>; amount: number;
  day: number;                         // 0 = last day of the month
  start: string; end?: string;
  every?: number;                      // months between repeats, counted from start; 1 if missing
  from?: string; to?: string; cat?: string; who: For;
  fund?: string;                       // SIP: the fund it buys
  skips?: Record<string, boolean>;
}
export interface Goal { id: string; name: string; target: number; by?: string; account?: string; saved?: number }
export interface Person { name: string; uid?: string }
export interface Book {
  people: { p1: Person; p2: Person };
  accounts: Record<string, Account>;
  categories: Record<string, Category>;
  recurring: Record<string, Recurring>;
  budgets: Record<string, number>;     // category id, or ALL
  garage: Record<string, Vehicle>; goals: Record<string, Goal>;
}
