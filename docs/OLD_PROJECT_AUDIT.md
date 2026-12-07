# MyPocket 1.x — Project Audit

Audit date: 2026-12-07.

Scope: read-only inspection of `old/`. Nothing in that directory was modified. The new application will not reuse the old production database and will not migrate historical records.

The historical tree is a JavaScript Express API, a React (JSX) Vite client, and a Kotlin Android client. There is no `old/shared/` package even though the old README mentions one. Documentation lives in `old/docs/` (`architecture.md`, `database.md`, `api.md`, `accounting.md`) and is partly behind the code.

## 1. What exists

### Backend (`old/server`)

Node.js 18+, Express 4, Mongoose 8, JavaScript (not TypeScript). Entry is `server.js` mounting `src/app.js`.

| Area | Location | Role |
| --- | --- | --- |
| Auth | `controllers/authController.js`, `routes/authRoutes.js`, `middleware/requireAuth.js`, `utils/tokenUtils.js` | Register, login, refresh, logout, logout-all, forgot/reset password, `/me` |
| Legacy ledger | `models/Transaction.js`, `controllers/transactionController.js` | Income/expense CRUD against the `transactions` collection |
| Persons | `models/Person.js`, `services/personService.js` | Per-user counterparties, case-insensitive lookup, exact unique index |
| Statements | `services/accountingService.js` | Dashboard totals, monthly trends, running balance, person ledgers — read from `journal_entries` |
| Double entry | `services/doubleEntryService.js`, `models/Account.js`, `models/JournalEntry.js`, `controllers/accountingController.js` | Chart of accounts, balanced journals, statements, reconciliation |
| AI context | `services/financialSummaryService.js`, `services/aiService.js` | Aggregates the `transactions` collection, then also attaches double-entry telemetry |
| Profile / settings | `profileService.js`, `settingsService.js` | Profile edits, password change, theme/currency/date format |
| Export | `services/exportService.js` | Excel statement via the `xlsx` package |
| Security middleware | Helmet, CORS, `express-rate-limit`, cookie-parser, Turnstile on some auth routes | Present, with the gaps listed below |

Dependencies of note: `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, `validator`, `xlsx`. No Zod, no Argon2, no OpenAPI generator, no structured logger, no test runner beyond ad-hoc `node test_*.js` scripts. `package.json` `"test"` is `node --test`, which does not execute those scripts.

### Web (`old/apps/web`)

React 18, Vite 5, Tailwind 3, React Router 6, Axios, Recharts, Lucide. JavaScript only. No TanStack Query, Zustand, React Hook Form, Zod, Framer Motion, PWA, or frontend tests.

Routes: `/login`, `/register`, `/forgot-password`, `/reset-password`, and an authenticated shell for dashboard, accounts, account detail, transactions, ledger, person detail, AI, profile, settings.

### Android (`old/apps/mobile`)

Kotlin activities and fragments: splash, onboarding, login, register, forgot password, main shell (home, accounts, transactions, AI, profile), add account, account detail, add transaction, reconcile, settings. Retrofit client with a bearer access token and refresh stored in `SharedPreferences` (`PreferenceManager`). Base path is the same `/api` surface. This client is a compatibility reference only. MyPocket 2.0 does not rebuild the native app in the first delivery, but the API must keep a bearer-token session path so a later Android client can attach without a second backend.

### Tests

Manual integration scripts, not a CI suite:

- `test_auth.js`, `test_security.js`, `test_accounting.js`, `test_accounting_core.js`, `test_accounting_api.js`, `test_financial_statements.js`, `test_stage_f_accounting_ux.js`, `test_profile_settings.js`, `test_ai.js`, `test_qa_hardening.js`

They require a live MongoDB and are not wired as `npm test`. There are no frontend or end-to-end tests.

## 2. Features that exist and must not be lost

1. Mobile-number login, plus username, email, full name, and date of birth at registration.
2. bcrypt password hashes (`select: false`), cost factor 12.
3. Multi-device sessions: refresh token stored only as a hash, device type/name, IP, user agent, expiry TTL, revocation, logout, logout-all.
4. Access token from `Authorization: Bearer` or an HTTP-only `access_token` cookie.
5. Password reset tokens stored hashed, single-use, 15-minute TTL. Unknown accounts get the same response as known accounts. The raw token is returned only when `NODE_ENV !== 'production'`.
6. Turnstile verification on selected auth routes.
7. User isolation: queries use `req.userId` from the verified token. `user_id` in the body is not the authority.
8. Income and expense as the everyday transaction types, with purpose, date, amount, and an optional person.
9. Extended business events: transfer, investment, borrow, repayment, lend, receivable payment, opening balance, adjustment, reversal.
10. Chart of accounts with classes ASSET, LIABILITY, EQUITY, INCOME, EXPENSE and the subtypes in `Account.js`.
11. System accounts created per user (owner equity, legacy wallet, salary, other income, food, travel, bills, shopping, general expense).
12. Journal invariant: at least two lines, debits equal credits, a line is not both a debit and a credit, amounts non-negative. Compared in paise.
13. Normal balances: asset and expense increase on debit; liability, equity, and income increase on credit.
14. Net worth changes only through income and expense. Transfers, investments, and loan principal do not enter profit and loss.
15. Opening balances post against Owner's Equity.
16. Reconciliation compares a user-supplied actual balance with the calculated book balance and does not post an adjustment by itself.
17. Person net balance = total received − total paid, with received mapped from INCOME, RECEIVABLE_PAYMENT, and BORROW, and paid mapped from EXPENSE, REPAYMENT, and LEND.
18. Running order: `date` ascending, then `created_at` ascending, then `_id` ascending.
19. Cash identity used by the product: current balance = total income − total expenses.
20. Dashboard KPIs, six-month trend, recent activity, Excel export, person search/autocomplete, AI chat with history, profile, password change, settings (theme, currency default INR, date format).
21. Consistent JSON envelope: `{ success, message, data }`.
22. AI rules worth keeping: server-side key, 15-second timeout, 20 requests / 15 minutes, `AI_NOT_CONFIGURED` when the key is missing, answers grounded on a computed summary, no financial mutations from the model.

## 3. Accounting semantics (as implemented)

Two formulas are both real, and they are not the same number:

| Figure | Rule | Source in the old code |
| --- | --- | --- |
| Current balance | Total income − total expense | `accountingService.getFinancialSummary` sums INCOME and EXPENSE journals only |
| Person net | Total received − total paid | `getLedgerSummary` / `getPersonLedgerDetail` |
| Account balance | Debit − credit for asset/expense; credit − debit otherwise | `doubleEntryService.getAccountBalance` |
| Net worth | Total assets − total liabilities | `getFinancialPosition` |
| Accounting equation | Assets = liabilities + equity + income − expenses | `is_balanced` check in `getFinancialPosition` |
| Net profit | Income accounts − expense accounts, date-filterable | `getProfitAndLoss` |
| Cash flow | Operating (income/expense), investing, financing (borrow, repayment, lend, receivable payment), transfers tracked separately | `getCashFlow` |

Amounts are JavaScript numbers. Arithmetic converts to integer paise with `Math.round(amount * 100)` before adding. Storage itself is not integer minor units, so values that are not exact in binary floating point can drift before that rounding.

`getFinancialSummary` and `getStatementWithRunningBalance` ignore journals with `is_legacy: true` and `status !== 'POSTED'`. `getLedgerSummary` does not filter `is_legacy`.

## 4. Database relationships

```
users 1—* sessions
users 1—* passwordresettokens
users 1—* transactions
users 1—* persons
users 1—1 user_settings
users 1—* chat_history
users 1—* accounts
users 1—* journal_entries
users 1—* reconciliation_logs
persons 1—* transactions (person_id, denormalized person_name)
persons 1—* journal_entries
accounts 1—* journal line account_id (embedded lines)
journal_entries optionally reference transactions and each other (reversal links)
```

There is no `email_verification_tokens` collection and no `audit_logs` collection. Journal lines are embedded, not a separate collection. `users.is_verified` defaults to `false` in the schema and is forced to `true` on register. `users.google_id` is unused.

Indexes worth keeping as ideas: unique mobile, username, and email; session refresh hash; session TTL on `expires_at`; password-reset token hash unique and TTL; transaction compounds on `(user_id, date)`, `(user_id, person_id, date)`, `(user_id, type)`; person unique `(user_id, name)`; account unique `(user_id, name)`.

## 5. Authentication and security as built

- Register sets `is_verified: true`. There is no email verification flow and no mailer. Forgot-password stores a token and, outside production, returns it in the JSON body. Production never emails it, so reset does not work for real users.
- Refresh rotation replaces the hash on the same session document. A reused old refresh token is simply "not found". It does not revoke the rest of that user's sessions. There is no token family.
- Web stores `access_token` and `refresh_token` in `localStorage` (`AuthContext.jsx`, `api.js`) and the API also sets HTTP-only cookies. Local storage is readable by any script on the origin.
- Cookie flags: `httpOnly`, `secure` in production, `sameSite: strict` in production and `lax` in development. No CSRF token. Cookie-authenticated POST requests are exposed to cross-site tricks that `SameSite=Lax` still allows on top-level navigations, and a stolen XSS payload can read localStorage even when cookies are `HttpOnly`.
- Login and register responses include the raw refresh token in the JSON body so the Android client and the current web client can persist it. That is required for bearer clients and incompatible with a web client that should rely on cookies only.
- CORS allowlists `CLIENT_URL`, localhost ports, and every origin ending in `.vercel.app`.
- Non-production JWT secrets fall back to hardcoded development strings in `config/env.js`.
- Access tokens are not bound to a session id. Logout revokes the refresh session but a stolen access token remains valid until it expires.
- No account-deletion endpoint.
- Search uses unsanitized `$regex` on transaction purpose and person name.
- Idempotency, when supplied, is implemented by prefixing the journal description with `[IDEM:key]` and looking that string up. Concurrent requests can both miss and both post. There is no unique index.
- `deleteAccount` hard-deletes every journal that touches the account, which erases the other side of those entries from history.
- `postJournalEntry` and `reverseJournalEntry` are not wrapped in a MongoDB transaction. A crash between creating the reversal and saving `status: REVERSED` leaves both entries posted, which doubles the economic effect in reverse.
- Rate limits exist (general 500 / 15 min, tighter auth and AI limits). There is no audit log of sensitive writes.
- AI calls Gemini with the key on the server. The key is not sent to the browser. The prompt forbids invented figures, but the model still receives a precomputed JSON summary and can misstate it; nothing checks the reply against the summary.

## 6. API surface (unversioned `/api`)

Auth: `POST /auth/register|login|refresh|logout|forgot-password|reset-password`, `POST /auth/logout-all`, `GET /auth/me`.

Transactions: `POST/GET /transactions`, `GET /transactions/summary|statement|export`, `GET/PUT/DELETE /transactions/:id`.

Persons: `GET /persons`, `GET /persons/search`.

Ledger: `GET /ledger`, `GET /ledger/:personId`.

AI: `POST /ai/chat`, `GET/DELETE /ai/history`.

Profile: `GET/PUT /profile`, `PUT /profile/password`.

Settings: `GET/PUT /settings`.

Accounting: `POST/GET /accounts`, `GET/PUT/DELETE /accounts/:id`, `GET /accounts/:id/transactions`, `POST /accounting/transactions`, `POST /accounting/transactions/:id/reverse`, `DELETE /accounting/transactions/:id` (this delete reverses; it does not remove the document), `GET /financial-position`, `GET /statements/balance-sheet|profit-loss|cash-flow`, `POST/GET /reconciliation/:accountId`.

Health: `GET /api/health` returns 200 or 503 from `mongoose.connection.readyState`. It sits behind the general rate limiter. There is no unauthenticated liveness route that skips the database, no readiness split, and no protected diagnostics route.

`old/docs/api.md` does not document the accounting routes. `old/docs/database.md` still describes `is_verified` defaulting to true and omits accounts, journals, and reconciliation logs. `old/docs/architecture.md` still describes the product as a single transaction ledger.

## 7. UI behavior

The web dashboard loads `GET /transactions/summary` and `GET /transactions/statement` (both journal-based) and also renders `FinancialPositionSummary` from `GET /financial-position`. Users can see a cash balance and a net-worth figure on the same screen without a clear distinction.

`transactionApi.createTransaction` posts to `/accounting/transactions`. `updateTransaction` still `PUT`s `/transactions/:id`, which updates the legacy `transactions` collection and does not change the journal the dashboard reads. Editing from the UI can therefore succeed while every total stays unchanged.

The statement endpoint classifies every non-`INCOME` journal as `type: 'expense'` for the old UI, including transfers and reversals. Running balance changes only for `INCOME` and `EXPENSE`, so a transfer row can appear as an expense that does not move the running figure.

Person detail, ledger list, accounts, reconciliation, AI chat, profile, and settings pages exist and call the API. Theme, currency, and date format are cached in `localStorage` and also saved through `/settings`. Settings `appearance` is a string in the model and an object in one of the documented examples.

There is no service worker, web manifest, or install flow. Layouts use Tailwind responsive classes. The product is usable on a phone width but it is a scaled dashboard, not a separate mobile navigation model. No bottom navigation.

Android covers login, accounts, accounting transactions, statements, reconciliation, persons, and AI. It does not cover the legacy `/transactions` CRUD path as its primary write API.

## 8. Defects and architectural weaknesses

These are the reasons the rebuild must not copy the data path.

1. **Two sources of truth.** `transactions` is what AI telemetry, `GET /transactions`, and transaction edit/delete use. `journal_entries` is what the dashboard, statement, running balance, ledger, and financial statements use. Creating a row in one collection does not create the other. `reference_transaction_id` is almost unused by the write paths.
2. **AI and dashboard can disagree.** `generateUserFinancialSummary` totals `Transaction` documents. The dashboard totals journals. A user who only posts accounting transactions gets an empty AI cash summary plus a populated double-entry block, or the reverse.
3. **Statement type collapse.** Non-income journals are labeled expense. Person-ledger "else" branches treat transfers, investments, opening balances, adjustments, and reversals as money paid.
4. **Running balance is computed in memory over every journal**, then filtered. Pagination is not applied before the scan. This is correct for a small ledger and will not stay correct or fast as history grows. Filtered running balances also drop the opening effect of rows outside the filter, because the cumulative figure is computed on the full set and then rows are removed — the surviving rows keep their full-history running balance, which is right for a bank statement and wrong if the UI presents the first visible row as starting from zero. The product should state which behavior it wants. The established rule is full-history chronology; filters must not restart the balance at zero.
5. **Hard delete versus reversal.** Legacy `DELETE /transactions/:id` removes the document. Accounting delete reverses. Account delete removes journals outright. Historical integrity is inconsistent.
6. **No multi-document transaction.** Reversal, opening balance, and idempotent create can tear.
7. **Idempotency is a description convention**, not a constraint.
8. **Float storage.** Paise rounding is applied at read time, not at write time.
9. **Date boundaries.** `new Date('YYYY-MM-DD')` is UTC midnight. A `to` filter can exclude the rest of that calendar day in Asia/Kolkata. Month buckets use `toISOString().slice(0, 7)`, which is also UTC.
10. **Case-sensitive unique person names** with a case-insensitive lookup. `Rahul` and `rahul` are different index keys. Concurrent creates can insert both; a later lookup returns one of them.
11. **Refresh reuse is not detected.** Rotation without family revocation means a stolen refresh token and the legitimate client can keep minting access until one of them loses the race.
12. **Tokens in localStorage**, alongside cookies.
13. **Email verification and password-reset delivery are unfinished.** `is_verified` is decorative.
14. **No CSRF defense** for cookie mutations.
15. **CORS wildcard for `*.vercel.app`.**
16. **Health check is a single route** that mixes liveness and database state and is rate-limited with the API.
17. **Account deletion of books is destructive** and not atomic.
18. **Cash-flow amount** uses `lines[0]` debit or credit. That matches two-line business entries and breaks if line order or an adjustment has more than one amount.
19. **Summary amount** uses the first debit line. Same assumption.
20. **`xlsx` 0.18.5** has a history of prototype-pollution and ReDoS advisories. Exports should move to a maintained writer (for example ExcelJS).
21. **Tests are scripts**, not an automated suite, and several inspect or mutate a real database (`inspect_db.js`, `migrate_data.js`, `create_test_user.js`).
22. **Frontend has no tests, no typed API contract, and no PWA.**
23. **Settings appearance type is inconsistent** between schema (string) and one API example (object).
24. **Keyword categorization** of expenses (regex on description) is heuristic and can mis-file a transaction. It must not be the only category control.
25. **Register marks the user verified** and still documents Turnstile. Email ownership is never proved.

## 9. What to redesign

- One ledger. Business transactions post balanced journals. User-facing "transactions" are a projection of those journals, not a second collection that can drift.
- Integer minor units (paise) at the database boundary.
- Reversal and correcting entries instead of silent edits or hard deletes of posted history. A user-facing "edit" posts a reversal and a replacement inside one MongoDB transaction.
- Web session cookies only. Bearer tokens only for non-browser clients, bound to a device session.
- Refresh-token families and reuse detection.
- Real email verification and real password-reset mail, with a documented provider and a safe failure when mail is not configured.
- Versioned `/api/v1` contracts shared with the web app.
- Dashboard copy that separates cash surplus (income − expense) from net worth (assets − liabilities).
- Mobile web navigation that is designed for a phone, plus a PWA that does not cache private API responses.
- External uptime checks against liveness and readiness. The old `/api/health` route is not that design.
- TypeScript on both sides, Zod at the boundary, automated tests for the accounting invariants.

## 10. What must not be copied

- Dual writes and dual reads across `transactions` and `journal_entries`.
- localStorage token persistence.
- Development JWT fallbacks that can accidentally boot outside production.
- Returning raw refresh tokens to the browser.
- Description-prefixed idempotency.
- Hard-deleting posted journals when an account or transaction is removed.
- Treating every non-income event as an expense in statements.
- Unbounded in-memory statement generation as the long-term query plan (a correct running balance may still need an ordered scan or a stored checkpoint; it must be specified and tested).
- Sample financial numbers in production UI. The AI examples in `old/docs/api.md` (₹15,000, ₹43,000) are documentation samples, not product data.
