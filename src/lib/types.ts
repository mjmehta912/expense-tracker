export type Kind = 'BANK' | 'CASH' | 'CARD' | 'INVEST' | 'LOAN';
export type TxnType = 'EXPENSE' | 'INCOME' | 'TRANSFER' | 'EMI' | 'ADJUST';
export type Who = 'p1' | 'p2' | 'BOTH';

/** All money is whole paise. Money owed (cards, loans) is a negative balance. */
export interface Account {
  id: string; name: string; kind: Kind; owner: Who;
  opening: number;
  openingDate: string;                 // '' = every entry counts
  sub?: string;                        // INVEST: STOCKS, MUTUAL FUND, OTHER INVESTMENT
  cost?: number;                       // INVEST: amount put in up to the opening date
  limit?: number; stmtDay?: number; dueDay?: number;   // CARD
  rate?: number;                       // LOAN: yearly interest %
  closed?: boolean; order: number;
}
export interface Category { id: string; name: string; kind: 'EXPENSE' | 'INCOME'; hidden?: boolean }
export interface Txn {
  id: string; type: TxnType; date: string; amount: number;
  from?: string; to?: string; cat?: string; payee?: string; note?: string; who: Who;
  principal?: number;                  // EMI: part that reduces the loan
  rec?: string; recMonth?: string;     // which bill, and which month of it, this settles
  by: string; at: number;
}
export interface Recurring {
  id: string; name: string; type: Exclude<TxnType, 'ADJUST'>; amount: number;
  day: number;                         // 0 = last day of the month
  start: string; end?: string;
  every?: number;                      // months between repeats, counted from start; 1 if missing
  from?: string; to?: string; cat?: string; who: Who;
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
  goals: Record<string, Goal>;
}
