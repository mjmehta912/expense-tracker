# GHAR KHATA

A shared household account book for two people: bank accounts, credit cards, investments, loans, bills, salaries, spending limits, goals and reports. Works on phone and computer, and offline. Based on the `money_tracker` project.

**Stack:** React, TypeScript and Vite, with Firebase Auth, Firestore and Hosting (free Spark plan).

## How money is recorded

| Entry | Use it for | Counts as spending |
|---|---|---|
| OUTGOING | Purchases from a bank, cash or card | Yes, on the day of purchase |
| INCOMING | Salary, interest, refunds | No |
| TRANSFER | Card bill payment, investing, cash withdrawal, sending money to each other | No |
| LOAN EMI | EMI from either person's account | Yes; only the principal reduces the loan |

- A card purchase is spending when it is made. Paying the card bill only moves money, so nothing is counted twice.
- Accounts start empty. Any account can be renamed, retyped or deleted; deleting one never changes another account's balance.
- Dashboard: opening + incoming - outgoing = closing, for any period. Investments show the amount invested there, and market value as WORTH NOW.
- A MUTUAL FUND account can list its funds. Its value is then units x NAV, and a transfer into it can say which fund it bought and how many units. New NAVs come from AMFI's own report, which `.github/workflows/prices.yml` puts on the `prices` branch for the whole market. mfapi.in (AMFI data, at times late) does the search and older NAVs, and stands in when that list is missing or old; only fund codes are sent.
- A SIP saved without units starts as an estimate and is set right from the NAV of its own date once that is out. Units you type are never changed.
- A STOCKS account lists shares the same way. `.github/workflows/prices.yml` puts the closing price of every NSE and BSE share on the `prices` branch each evening; the app reads the whole list, so it never shows which shares you own.
- An account can belong to FAMILY (DAD, MOM). It is tracked and shown under INVESTMENTS, but left out of net worth, income, spending and limits. Its investments can be bought and sold without a bank account.
- Selling part of a holding takes out cost at the average price; the rest is booked profit or loss.
- A bank account can have a minimum balance. USABLE is the balance less that; net worth still counts the full balance.
- GARAGE keeps each vehicle's owner, papers, service history and documents. Its cost comes only from entries marked with the vehicle, so nothing is counted twice. Each document is one Firestore document of up to 0.9 MB; photos are made smaller first.
- Signing out erases the copy of the book kept on the device, after everything is online. On a SHARED computer nothing is kept on disk, and closing the tab or 10 idle minutes signs out.
- Text is saved in capitals. Amounts are saved as whole paise.

## Commands

```bash
npm install
npm run dev          # uses the LIVE database
npm test             # money calculations
npm run test:rules   # security rules (needs Java 21+)
npm run deploy       # test, build, publish site and rules
```

Full browser test: start `firebase emulators:start --project demo-book --only auth,firestore` and `npm run dev:emu`, then run `node tests/e2e.mjs <screenshot-folder>`, `node tests/funds.mjs <screenshot-folder>`, `node tests/stocks.mjs <screenshot-folder>`, `node tests/family.mjs <screenshot-folder>`, `node tests/lock.mjs <screenshot-folder>`, `node tests/spentfor.mjs <screenshot-folder>`, `node tests/signout.mjs <screenshot-folder>` `node tests/garage.mjs <screenshot-folder>` and `node tests/scroll.mjs`. Run at most two at the same time: more overloads the emulator and shows as HTTP 400.

## Data and access

```
profiles/{uid}                     which book a login belongs to
households/{id}                    the two members
households/{id}/book/main          accounts, categories, monthly items, targets
households/{id}/months/{YYYY-MM}   that month's entries
invites/{code}                     one-time code, valid 7 days
```

`firestore.rules` lets only the two members read or write a book. The Firebase web config in the source is a public identifier, not a secret. Collections from the first version (`expenses`, `categories`, `paid_by`, `types`, `users`) are untouched and keep their own rules.
