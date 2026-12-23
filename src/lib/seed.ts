import type { Category } from './types';
import { newId } from './format';
const EXP = ['GROCERIES', 'MILK & DAIRY', 'EATING OUT', 'RENT & MAINTENANCE', 'ELECTRICITY & GAS', 'MOBILE & INTERNET', 'FUEL', 'TRAVEL', 'SHOPPING', 'HEALTH', 'INSURANCE', 'EDUCATION', 'FAMILY & GIFTS', 'ENTERTAINMENT', 'HOUSEHOLD HELP', 'LOAN EMI', 'TAX & FEES', 'MISCELLANEOUS'];
const INC = ['SALARY', 'BONUS', 'INTEREST & DIVIDEND', 'REFUND & CASHBACK', 'OTHER INCOME'];
export function seedCategories(): Record<string, Category> {
  const r: Record<string, Category> = {};
  for (const [kind, names] of [['EXPENSE', EXP], ['INCOME', INC]] as const)
    for (const name of names) { const id = newId(); r[id] = { id, name, kind }; }
  return r;
}
