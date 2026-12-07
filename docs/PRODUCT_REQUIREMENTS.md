# MyPocket 2.0 — Product Requirements

Status: approved for implementation planning. Source of product intent is the rebuild brief plus behavior that the audit found in `old/` and marked as must-keep. Figures shown to users always come from the backend.

## 1. Product

MyPocket 2.0 is a personal finance system for one user at a time: record money in and out, keep a person-wise ledger, and produce statements that stay balanced. It is not a bank, a tax product, or a multi-user company ledger.

Default currency is INR. Amounts display with the rupee sign and Indian grouping (`₹12,34,567.89`). Other ISO currencies may be selected later as a display and storage currency for that user; mixed-currency books are out of scope. One user, one currency.

Primary client: the web app, installable as a PWA, with a phone layout that is not a squeezed desktop layout. A future Android app will use bearer tokens against the same API. The native app is not part of this delivery.

## 2. Users and isolation

Each account owns its people, accounts, journals, chat, sessions, and settings. A request never accepts `user_id` as proof of ownership. Cross-user access returns 404 for resources that should not be enumerable.

## 3. Authentication and account

| Requirement | Acceptance |
| --- | --- |
| Register with mobile number, username, email, full name, date of birth, password | Duplicate mobile, username, or email is rejected. Password is hashed with Argon2id. The API never returns the hash. |
| Email verification | A single-use token is stored hashed. The user cannot post financial writes until the email is verified. Login may succeed and return a limited session so the user can request a new message. |
| Login with mobile number or email | Unknown user and wrong password return the same error. |
| Forgot and reset password | Response does not reveal whether the account exists. Reset token is single-use, hashed, short-lived, and delivered by email. Success revokes all sessions. |
| Sessions | Access JWT is short-lived. Refresh tokens rotate. Reuse of a rotated token revokes that token family. Logout revokes the current session. Logout-all revokes every session. |
| Web cookies | Access and refresh cookies are `HttpOnly`, `Secure` in production, and `SameSite=Lax` or stricter. The browser client does not receive raw tokens in JSON and does not write them to `localStorage` or `sessionStorage`. |
| CSRF | Cookie-authenticated mutations require a CSRF defense. Bearer-authenticated calls are exempt. |
| Android-compatible bearer flow | A client that declares itself a device receives tokens in the body, stored by that client, tied to a session row with device name and type. |
| Profile | Update name, username, email, date of birth, and photo. Changing email requires a new verification. Mobile number changes only through a dedicated verified flow, not a generic profile patch. |
| Password change | Requires the current password and revokes other sessions. |
| Account deletion | Requires the current password and an explicit confirmation phrase. Sessions are revoked. Personal identifiers are removed or anonymized. Financial rows are deleted with the user or retained only inside an irreversible deletion job. The response does not leave a usable login. |
| Active sessions | The user can list and revoke individual sessions. |

Turnstile (or an equivalent bot check) stays on register, login, and forgot-password when the secret is configured. If it is not configured, development may skip it; production must fail closed on those routes.

## 4. Dashboard

All numbers are from `GET` APIs. The screen shows:

- Cash surplus: total income − total expenses (posted income and expense events only).
- Total income, total expenses, net cash flow for the selected range.
- Net worth: assets − liabilities, labeled as financial position, not as "current balance".
- Monthly overview, weekly and monthly expense trend, income versus expense.
- Recent transactions.
- Top spending purposes or expense accounts.
- Counterparty overview (received, paid, net) for the range.
- Loading skeletons, empty states, and an error state with retry.

Date-range filtering is inclusive of the user's calendar dates in `Asia/Kolkata` unless the user profile later stores another timezone. The default range for the dashboard is the current calendar month, with an all-time option.

The UI must not compute these totals from a list of transactions it happens to have loaded.

## 5. Transactions

Everyday types the user sees first: income and expense.

Additional types, preserved from the accounting model: transfer, investment, borrow, repayment, lend, receive repayment of a loan the user made, opening balance (system-posted), adjustment (explicit), reversal (system-posted).

Fields: amount (greater than zero, at most two decimal places), purpose/description, date, notes, counterparty when the type involves another person, source and destination accounts required by the type, category/expense or income account. Payment method is the source asset or liability account, not a separate free-text field, unless a later phase adds it. Attachments are out of scope until an object-storage provider is chosen; the schema may reserve a nullable list and the UI must not show a dead upload button.

Behavior:

- Create, view, edit, and delete.
- Edit of a posted entry is a reversal plus a new posted entry, linked, in one database transaction. The original row remains visible as reversed.
- Delete of a posted entry is a reversal, not a physical delete. The UI may say "Delete" if the copy explains that the entry is voided and the books stay auditable.
- Search, type filter, person filter, date range, sort, pagination.
- Excel export of the filtered statement.
- Server-side validation.
- Idempotency key on creates so a double submit does not post twice.

Quick entry supports income and expense with amount, purpose, date, optional person, and the default cash account.

## 6. Accounting and ledger

The backend is the only place balances are calculated.

Invariants that tests must enforce:

1. Every posted journal has total debits equal to total credits, in integer paise.
2. Cash surplus = sum of posted income − sum of posted expense. Transfers, investments, borrowing, lending, opening balances, and reversals do not change this surplus except when the reversal undoes an income or expense.
3. Net worth changes only when income or expense is posted (including their reversals).
4. Assets = liabilities + equity, where equity includes owner equity and retained earnings (income − expenses).
5. Person net = amount received from that person − amount paid to that person, using the type mapping in the database design. Transfers between the user's own accounts do not affect a person.
6. Running balance order is `date` ascending, then `created_at` ascending, then `_id` ascending, over posted entries. Reversed originals stay in history with status `REVERSED` and do not affect the running figure; their reversal entry does.
7. A filtered statement does not recompute the running balance from the filtered subset alone. The running figure is the balance after that entry in the full ordered book (or in the full ordered account), including rows hidden by the filter.
8. Reconciliation stores calculated balance, stated balance, and variance. Variance of zero is reconciled. A non-zero variance does not create a journal.

Opening and closing balances are returned for a requested period: opening is the running balance before the first entry in range; closing is the running balance after the last entry in range.

General ledger and per-person ledger support the same filters and an Excel export.

Financial corrections never update debit or credit amounts on a posted line.

MongoDB multi-document transactions are required for any operation that writes more than one accounting document. Production runs against a replica set (Atlas). If a transaction cannot start, the write fails. It does not fall back to non-atomic writes.

## 7. Counterparties

Add, edit, view, archive. Archive is the default instead of delete when any journal references the person. Hard delete is allowed only when nothing references them.

Autocomplete and search are scoped to the user. Names are unique per user without regard to case or surrounding spaces. The stored display name preserves the user's capitalization.

Person detail shows history, received, paid, net, and an export.

## 8. Reports

Generated on the server, for a date range, and for a calendar month or year:

- Income statement (profit and loss).
- Expense statement (the expense side, also available inside the income statement).
- Cash flow statement (operating, investing, financing, internal transfers separated).
- Balance sheet / financial position as of a date.
- Person-wise report.
- Monthly and annual summaries.

Excel download and a print stylesheet. Charts on the web are visualizations of these payloads.

## 9. AI assistant

The user can ask for balance, this month's spending, top spending, month comparison, money received from or paid to a person, an activity summary, and unusual spending. The assistant:

- Calls the model only from the server.
- Receives a summary computed by the same services as the reports. It does not query the database with model-written filters.
- Refuses to invent numbers. A post-check compares currency amounts in the reply against amounts present in the supplied summary when that check is practical; if the check cannot prove safety, the reply is still clearly framed as generated text and the UI shows the structured figures beside it.
- Does not create, edit, or delete financial records. The product has no tool-calling path in this version.
- Stores chat turns per user. Clearing history does not touch journals.
- Rate-limits and times out (15 seconds unless operations configure otherwise).
- Returns a clear 503 with code `AI_NOT_CONFIGURED` when the provider key is absent. The chat page explains that, and the rest of the app keeps working.

## 10. Profile and settings

Profile fields listed above. Settings: theme (`light`, `dark`, `system`), currency (default `INR`), date format (default `DD/MM/YYYY`), theme color, compact appearance, notification preferences (stored even if push is not sent yet; the UI must not pretend a notification was sent). Security settings link to password, sessions, and deletion.

## 11. Health and monitoring

- `GET /health` — process up, no database query.
- `GET /health/ready` — MongoDB ping, 200 or 503.
- `GET /health/details` — uptime, memory, version, last successful database check. Requires a monitor secret. Public callers receive 401 without body details.

An external monitor polls liveness and readiness every 60 seconds. The app does not run that poll in the browser. Documentation states that a Render free instance can sleep, and that a health URL does not keep a sleeping free instance awake unless the host is configured for always-on.

## 12. Real-time behavior

After a successful financial mutation the web client invalidates the affected queries and refetches. Optimistic updates are allowed only for non-financial UI state (theme, closing a dialog). Balances update when the server response arrives.

Socket.IO is not a launch requirement. The HTTP API remains the source of truth. A later phase may add user-scoped events for multi-device refresh; it must not broadcast financial payloads to a global room.

## 13. Quality bar

A feature is done when its API tests pass and the web flow works against that API: loading, empty, error, and success. No dead controls. No sample balances in production screens.

Backend tests cover auth, authorization, isolation, transactions, ledger order, statement invariants, reports, idempotency, concurrent double-submit, AI failure modes, and health routes.

Frontend tests cover formatting, form validation, auth redirects, and the main transaction and dashboard states. An end-to-end script covers the path in the brief: register, verify, login, income, expense, dashboard totals, running balance, person ledger, edit, reversal, reports, logout, unauthorized access, and a second user who cannot read the first user's data.

## 14. Out of scope for the first production cut

- Importing the old database.
- Native Android rewrite (API compatibility only).
- Receipt image upload.
- Multi-currency books, investments mark-to-market, budgets, and bill reminders as automated jobs.
- AI that posts transactions.
- Shared household logins.
