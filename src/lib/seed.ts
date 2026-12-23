import type { Category } from './types';
import { newId } from './format';
const EXP = ['RENT', 'FOOD', 'GROCERIES', 'BILLS', 'SHOPPING', 'TRAVEL', 'FUEL', 'LOAN EMI', 'MEDICAL', 'OTHER'];
const INC = ['SALARY', 'BUSINESS INCOME', 'DIVIDEND', 'INTEREST', 'OTHER INCOME'];
export function seedCategories(): Record<string, Category> {
  const r: Record<string, Category> = {};
  for (const [kind, names] of [['EXPENSE', EXP], ['INCOME', INC]] as const)
    for (const name of names) { const id = newId(); r[id] = { id, name, kind }; }
  return r;
}
