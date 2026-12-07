# MyPocket 2.0 — API Specification

Base path: `/api/v1`.

Health routes live at the process root (`/health`, `/health/ready`, `/health/details`) so a platform health check does not depend on the version prefix. They are specified in section 8.

This document is the contract to implement. OpenAPI will be generated from the routers during implementation and checked against these routes. Shared Zod schemas in `shared/contracts` are the source for request bodies.

## 1. Conventions

Success:

```json
{
  "success": true,
  "message": "Human-readable result",
  "data": {},
  "meta": null
}
```

`meta` carries pagination when a list is paged:

```json
{ "page": 1, "limit": 20, "total": 135, "pages": 7 }
```

Cursor lists use `meta.next_cursor` instead of page numbers.

Error:

```json
{
  "success": false,
  "message": "Summary",
  "code": "VALIDATION_ERROR",
  "errors": [{ "path": "amount", "message": "Amount must be greater than zero" }],
  "data": null,
  "meta": null
}
```

| HTTP | `code` | When |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | Malformed JSON or invalid id |
| 401 | `UNAUTHENTICATED` | Missing or invalid session |
| 401 | `TOKEN_EXPIRED` | Access token expired |
| 403 | `FORBIDDEN` | CSRF failure, unverified email on a financial write, inactive account |
| 403 | `CSRF_FAILED` | Cookie client omitted or mismatched `X-CSRF-Token` |
| 404 | `NOT_FOUND` | Missing or owned by someone else |
| 409 | `CONFLICT` | Duplicate identity, idempotency key reused with a different body, unbalanced state |
| 422 | `VALIDATION_ERROR` | Zod failure |
| 429 | `RATE_LIMITED` | Limiter |
| 500 | `INTERNAL` | Unexpected |
| 503 | `AI_NOT_CONFIGURED` | AI key missing |
| 503 | `NOT_READY` | Readiness failed |
| 504 | `AI_TIMEOUT` | Provider exceeded the timeout |

Amounts in JSON are decimal strings with two digits (`"2500.00"`). Dates in filters are `YYYY-MM-DD`, inclusive in the user timezone. Timestamps in payloads are ISO-8601 UTC.

Authentication:

- Browser: cookies `access_token`, `refresh_token` (`HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/`). Mutating methods send `X-CSRF-Token` equal to the non-HTTP-only `csrf_token` cookie.
- Device: `Authorization: Bearer <access>` and `X-Client-Type: device`. No CSRF. Refresh sends the refresh token in the body.

The server ignores `user_id` on every body.

Financial POST endpoints accept `Idempotency-Key`.

## 2. Auth `/api/v1/auth`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/register` | Public, rate limited, Turnstile | Create user, seed accounts and settings, send verification email |
| POST | `/verify-email` | Public | Body `{ token }`. Marks email verified |
| POST | `/resend-verification` | Session | Sends a new verification token |
| POST | `/login` | Public, rate limited | Mobile or email plus password |
| POST | `/refresh` | Refresh cookie or body | Rotate refresh token |
| POST | `/logout` | Session or refresh cookie | Revoke this session |
| POST | `/logout-all` | Access session | Revoke all sessions, bump `token_version` |
| GET | `/me` | Access session | Safe profile |
| POST | `/forgot-password` | Public | Always the same success message |
| POST | `/reset-password` | Public | `{ token, new_password }` |
| GET | `/sessions` | Access session | List sessions except token hashes |
| DELETE | `/sessions/:id` | Access session | Revoke one session |

Register body: `mobile_number`, `username`, `email`, `full_name`, `date_of_birth`, `password`, `turnstile_token`.

Login body: `identifier`, `password`, `turnstile_token`. Device clients may send `device_name`.

Web login `data` is `{ user, csrfToken }` and Set-Cookie headers. Device login `data` adds `accessToken` and `refreshToken`.

`user` object: `id`, `mobile_number`, `username`, `email`, `email_verified`, `full_name`, `date_of_birth`, `profile_photo_url`, `timezone`, `created_at`. Never `password_hash`.

## 3. Profile `/api/v1/profile`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Same safe profile as `/auth/me` |
| PATCH | `/` | `full_name`, `username`, `date_of_birth`, `profile_photo_url`, `timezone` |
| POST | `/email` | Start email change. New address must be verified before it replaces the old one |
| PUT | `/password` | `current_password`, `new_password`. Revokes other sessions |
| DELETE | `/` | `current_password`, `confirmation: "DELETE"` |

## 4. Settings `/api/v1/settings`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Settings, created with defaults on first read |
| PUT | `/` | `theme`, `currency`, `date_format`, `theme_color`, `compact_mode`, `notify_security` |

`currency` in this version accepts `INR` only. Other codes return 422 until multi-currency exists.

## 5. Accounts `/api/v1/accounts`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Active and archived accounts with balances from the ledger |
| POST | `/` | Create account. Optional `opening_balance` posts an opening journal |
| GET | `/:id` | Account plus balance |
| PATCH | `/:id` | Name, institution, description, active flag. Class and type are immutable. System accounts reject archive |
| GET | `/:id/statement` | Account statement, running balance, cursor, `from`, `to` |

Balances in these payloads are computed. They are not fields the client can set.

## 6. Persons `/api/v1/persons`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | List, optional `q`, `include_archived` |
| POST | `/` | Create. 409 if `name_key` exists |
| GET | `/search` | Autocomplete, `q` required, limit max 20 |
| GET | `/:id` | Detail plus summary totals |
| PATCH | `/:id` | Rename or archive |
| DELETE | `/:id` | Only when no journal references the person. Otherwise 409 with a message to archive |

## 7. Transactions `/api/v1/transactions`

These are journals. The word "transaction" is the product term.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/` | Post a business event. Requires verified email and idempotency key |
| GET | `/` | Paged list, filters below, no running balance |
| GET | `/summary` | Dashboard totals for `from` and `to` |
| GET | `/statement` | Chronological statement with running cash surplus, opening and closing |
| GET | `/export` | Excel file for the same filters as the statement |
| GET | `/:id` | One entry including lines and status |
| POST | `/:id/reversal` | Void a posted entry |
| POST | `/:id/replacement` | Edit: reversal plus new body, one transaction |

POST body (income example):

```json
{
  "transaction_type": "INCOME",
  "amount": "1500.00",
  "date": "2026-12-07",
  "description": "Salary",
  "notes": "",
  "to_account_id": "asset account id",
  "income_account_id": "income account id",
  "person_id": null
}
```

Expense uses `from_account_id` and `expense_account_id`. Transfer uses `from_account_id` and `to_account_id`. Other types use the account ids defined in `old` `processBusinessTransaction` and restated in `docs/NEW_ARCHITECTURE.md`. The server checks account class. It does not trust a client-supplied debit and credit list except for `ADJUSTMENT`, which still must balance and must reference only the caller's accounts.

List filters: `type`, `person_id`, `account_id`, `from`, `to`, `q` (description and person name, escaped), `status`, `sort` (`date_desc` default, `date_asc`, `amount_desc`, `amount_asc`).

`GET /summary` data:

```json
{
  "currency": "INR",
  "from": "2026-12-01",
  "to": "2026-12-07",
  "total_income": "0.00",
  "total_expense": "0.00",
  "cash_surplus": "0.00",
  "net_worth": "0.00",
  "total_assets": "0.00",
  "total_liabilities": "0.00",
  "monthly_trends": [],
  "weekly_expense_trend": [],
  "top_expense_accounts": [],
  "top_persons": [],
  "recent": []
}
```

Empty books return zeros, not omitted fields, and not sample rupee amounts.

Statement rows include `id`, `date`, `created_at`, `transaction_type`, `description`, `amount`, `person`, `running_balance`, `status`. `running_balance` is the cash surplus after that income or expense. Rows that do not affect cash surplus still appear, in order, with the running figure unchanged, and their `transaction_type` is the real type, not forced to `expense`.

## 8. Ledger `/api/v1/ledger`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Every person with received, paid, net, count, for optional `from` and `to` |
| GET | `/:personId` | Person statement, running net, opening, closing |
| GET | `/:personId/export` | Excel |

Received types: `INCOME`, `RECEIVABLE_PAYMENT`, `BORROW`. Paid types: `EXPENSE`, `REPAYMENT`, `LEND`. Other types do not move person net. Reversed entries are excluded from the sums. The reversal entry carries the opposite effect because its type is `REVERSAL` and the service applies the inverse of the original type rather than treating `REVERSAL` as a payment.

## 9. Reports `/api/v1/reports`

All require auth and a verified email. Query: `from`, `to`. Month and year shortcuts: `month=2026-12`, `year=2026`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/income-statement` | Profit and loss |
| GET | `/expenses` | Expense accounts for the range |
| GET | `/cash-flow` | Operating, investing, financing, transfers |
| GET | `/balance-sheet` | Position as of `to` (default today) |
| GET | `/monthly` | Twelve months or one `month` |
| GET | `/annual` | One `year` |
| GET | `/persons` | Person report for the range |
| GET | `/export` | Excel workbook. Query `report` selects which statement |

Printable HTML is a web route that renders these JSON payloads. The API does not return PDF in this version.

## 10. AI `/api/v1/ai`

| Method | Path | Limit | Purpose |
| --- | --- | --- | --- |
| POST | `/chat` | 20 / 15 min / user | `{ message }` max 500 characters |
| GET | `/history` | Standard | Last 50 turns |
| DELETE | `/history` | Standard | Delete this user's messages |

`data.reply` is the assistant text. `data.figures` repeats the structured summary the model was given (totals only, not a dump of every journal) so the UI can show numbers that did not pass through the model.

Missing key: 503 `AI_NOT_CONFIGURED`. Timeout: 504 `AI_TIMEOUT`.

## 11. Health

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | None | `{ "status": "ok" }` |
| GET | `/health/ready` | None | 200 `{ "status": "ready" }` or 503 `{ "status": "not_ready" }` |
| GET | `/health/details` | Bearer `HEALTH_DETAILS_TOKEN` | `version`, `uptime_seconds`, `memory`, `database`, `last_ready_at` |

Details never include the Mongo URI, host list, or environment secrets. A wrong token is 401 with `{ "success": false, "code": "UNAUTHENTICATED" }` and no diagnostics.

`/api/v1/health` is not used, to avoid two health URLs.

## 12. Compatibility note for a future Android client

Device login, refresh, logout, and the bearer middleware are part of this API even though the native app is not rebuilt now. Paths are versioned. The old unversioned `/api/...` routes are not served by the new process, so the old Android binary will not talk to the new server without an update. That is intentional. The new contract is documented here so the next Android client has one target.
