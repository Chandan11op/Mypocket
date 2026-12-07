# MyPocket 2.0 — Database Design

Database: a new MongoDB Atlas database named `mypocket`. The old cluster and the old collections are not read or written by this application.

Engine assumptions: replica set, so multi-document transactions are available. Every financial command that inserts or updates more than one document uses a transaction. Indexes are created explicitly. Timestamps are UTC `Date` values named `created_at` and `updated_at`.

Money inside MongoDB is an integer number of paise (`amount_paise`, `debit_paise`, `credit_paise`). API decimal strings are converted before insert. A journal line stores paise, not a JavaScript float.

User isolation: every user-owned query includes `user_id` taken from the session. Unique indexes that include `user_id` keep one user's names from colliding with another's.

## 1. Collections

### `users`

| Field | Rules |
| --- | --- |
| `mobile_number` | Required, unique, normalized digits |
| `username` | Required, unique, lowercase, 3–30 |
| `email` | Required, unique, lowercase |
| `email_verified_at` | Date or null |
| `full_name` | Required, trimmed, max 100 |
| `date_of_birth` | Required date |
| `password_hash` | Argon2id string, `select: false` |
| `profile_photo_url` | Optional string, max length, https only |
| `timezone` | Default `Asia/Kolkata` |
| `token_version` | Integer, default 0, bumped on password change and logout-all |
| `status` | `active` or `deleted` |
| `created_at`, `updated_at` | Dates |

No `google_id` until a Google sign-in phase exists. Password hash is stripped in JSON transforms.

Indexes: unique `mobile_number`, unique `username`, unique `email`.

### `sessions`

| Field | Rules |
| --- | --- |
| `user_id` | Required, indexed |
| `family_id` | Required UUID, groups rotated tokens |
| `refresh_token_hash` | SHA-256, unique |
| `client_type` | `web` or `device` |
| `device_type` | `web`, `android`, `ios`, `unknown` |
| `device_name` | Max 100 |
| `ip_address`, `user_agent` | Optional, truncated |
| `expires_at` | TTL index, `expireAfterSeconds: 0` |
| `revoked_at` | Null when active |
| `last_used_at` | Date |
| `created_at`, `updated_at` | Dates |

Indexes: unique `refresh_token_hash`; `(user_id, revoked_at)`; `(family_id)`; TTL on `expires_at`.

The raw refresh token is never stored.

### `password_reset_tokens`

`user_id`, `token_hash` (unique), `used_at` (null until used), `expires_at` (TTL), `created_at`.

A reset marks `used_at` inside the same transaction as the password change. TTL removes the document later. Lookup requires `used_at: null` and `expires_at > now`.

### `email_verification_tokens`

Same shape as password reset tokens: `user_id`, `token_hash` unique, `used_at`, `expires_at` TTL, `created_at`.

### `accounts`

Chart of accounts, one set per user.

| Field | Rules |
| --- | --- |
| `user_id` | Required |
| `name` | Required, trimmed, max 100 |
| `account_class` | `ASSET`, `LIABILITY`, `EQUITY`, `INCOME`, `EXPENSE` |
| `account_type` | Same subtype enum as `old/server/src/models/Account.js` |
| `institution_name`, `description` | Optional |
| `currency` | Default `INR`, must match the user currency in this version |
| `is_active` | Default true. Archive sets false |
| `is_system` | System rows cannot be archived or renamed into another class |
| `opening_balance_paise` | Metadata only. The economic effect is the opening journal |
| `opening_balance_date` | Date |
| `last_reconciled_at`, `last_reconciled_balance_paise` | Optional |
| `created_at`, `updated_at` | Dates |

Indexes: unique `(user_id, name)`; `(user_id, account_class)`; `(user_id, is_active)`.

Seeded per user at registration: Owner's Equity; Cash Wallet; Salary Income; Other Income; Food & Dining; Travel & Transport; Bills & Utilities; Shopping; General Expense. This matches the old default chart so the business mapping does not change meaning.

### `journal_entries`

The ledger. Lines are embedded because they are written and validated as one unit. A separate `journal_lines` collection would add a second write without a query that needs it.

| Field | Rules |
| --- | --- |
| `user_id` | Required |
| `date` | Transaction date (calendar instant at start of that civil date in the user timezone, stored UTC) |
| `transaction_type` | `INCOME`, `EXPENSE`, `TRANSFER`, `INVESTMENT`, `BORROW`, `REPAYMENT`, `LEND`, `RECEIVABLE_PAYMENT`, `OPENING_BALANCE`, `ADJUSTMENT`, `REVERSAL` |
| `status` | `POSTED` or `REVERSED`. Drafts are not stored |
| `description` | Required, max 250 |
| `notes` | Optional, max 2000 |
| `person_id` | Optional |
| `person_name` | Denormalized display snapshot |
| `lines` | At least two. See below |
| `reverses_entry_id` | Set on a reversal |
| `reversed_by_entry_id` | Set on the original when reversed |
| `replaces_entry_id` | Set on the new entry created by an edit |
| `created_at`, `updated_at` | `created_at` is the chronology key and does not change. `updated_at` may change when reversal pointers are set |

Line:

| Field | Rules |
| --- | --- |
| `account_id` | Required |
| `debit_paise` | Integer ≥ 0 |
| `credit_paise` | Integer ≥ 0 |
| `memo` | Optional |

Schema validation rejects a line with both sides non-zero, a line with both sides zero, fewer than two lines, and a document whose debit paise sum differs from its credit paise sum. This repeats the service check so a buggy caller cannot insert an unbalanced document.

Indexes:

- `(user_id, date, created_at, _id)` for the running-balance order
- `(user_id, status, date)`
- `(user_id, transaction_type, date)`
- `(user_id, person_id, date, created_at, _id)`
- `(user_id, lines.account_id, date)`

`is_legacy` is not carried forward. There is no second ledger to migrate.

### `persons`

| Field | Rules |
| --- | --- |
| `user_id` | Required |
| `name` | Required, trimmed, max 100 |
| `name_key` | Lowercase trimmed name, used for uniqueness |
| `archived_at` | Null when active |
| `created_at`, `updated_at` | Dates |

Unique index `(user_id, name_key)`. Search uses a bounded prefix or a case-insensitive anchored pattern on `name_key`, not an unsanitized user regex.

### `idempotency_keys`

| Field | Rules |
| --- | --- |
| `user_id` | Required |
| `key` | Client-supplied, max 100 |
| `request_hash` | Hash of the canonical body |
| `journal_entry_id` | Result |
| `created_at` | Date |
| `expires_at` | TTL, 24 hours |

Unique `(user_id, key)`.

### `user_settings`

One document per user.

| Field | Default |
| --- | --- |
| `user_id` | Unique |
| `theme` | `system` (`light`, `dark`, `system`) |
| `currency` | `INR` |
| `date_format` | `DD/MM/YYYY` |
| `theme_color` | `emerald` |
| `compact_mode` | false |
| `notify_security` | true |
| `updated_at` | Date |

`appearance` is a boolean `compact_mode`, not a free string and not a nested object. That removes the old schema/docs mismatch.

### `chat_messages`

| Field | Rules |
| --- | --- |
| `user_id` | Required |
| `role` | `user` or `assistant` |
| `content` | Max 8000 |
| `created_at` | Date |

Index `(user_id, created_at)`. No TTL by default; the user can delete their history. The collection is not a financial record.

### `reconciliation_logs`

`user_id`, `account_id`, `as_of`, `calculated_balance_paise`, `actual_balance_paise`, `variance_paise`, `is_reconciled`, `notes`, `created_at`.

Index `(user_id, account_id, created_at)`.

Writing a log does not write a journal.

### `audit_logs`

Append-only operational record, not a general event bus.

Events: `auth.login`, `auth.logout`, `auth.logout_all`, `auth.password_changed`, `auth.password_reset`, `user.deleted`, `journal.posted`, `journal.reversed`, `account.created`, `account.archived`, `person.archived`, `reconciliation.recorded`.

Fields: `user_id`, `action`, `target_type`, `target_id`, `ip_address`, `meta` (small object: amounts in paise and type, never a password or token), `created_at`.

Index `(user_id, created_at)`.

## 2. Relationships

```
users 1—* sessions
users 1—* password_reset_tokens
users 1—* email_verification_tokens
users 1—1 user_settings
users 1—* accounts
users 1—* persons
users 1—* journal_entries
users 1—* reconciliation_logs
users 1—* chat_messages
users 1—* audit_logs
users 1—* idempotency_keys
persons 0—* journal_entries
accounts 1—* journal line references
journal_entries 0—1 reversal journal_entries (reverses_entry_id)
```

Mongoose refs are not foreign keys. Services check ownership before writing a `person_id` or `account_id`. A journal insert and its audit row share a transaction. Deleting a user deletes owned documents in a transaction and then the user.

Persons with journals are archived, not removed. Accounts with posted lines are archived, not removed. System accounts cannot be archived.

## 3. Collections intentionally omitted

| Name | Reason |
| --- | --- |
| `transactions` as a second amount store | It drifted from journals in the old app. User-facing transaction lists are queries over `journal_entries`. |
| `journal_lines` | Lines are embedded and validated with the parent. |
| `categories` | Expense and income accounts already classify spending. |
| `attachments` | No storage provider in this version. |
| `socket` presence | No realtime channel in the launch design. |

## 4. Query patterns

- Dashboard totals: aggregate posted, non-reversed income and expense lines by account class for a date range, match `user_id`.
- Running balance: sort `(date, created_at, _id)` ascending. Opening balance for a page is the signed sum of all prior posted entries for that book.
- Person ledger: same order, match `person_id`, apply the received/paid mapping from the architecture document.
- Pagination: `page` and `limit` (max 100) for lists that do not need a running figure. Statements that show a running figure use a cursor and an opening balance so page two does not restart at zero.
- Ready check: `db.admin().ping()` or a `users` estimated ping on the existing pool, with a timeout under two seconds.

## 5. Integrity rules enforced in tests

- Unbalanced journals cannot be saved.
- Two income posts and one expense produce cash surplus equal to the paise arithmetic.
- A transfer leaves cash surplus and net worth unchanged.
- Reversing an expense restores the previous surplus.
- Editing an expense leaves one reversed entry and one new posted entry, and the surplus matches the edited amount.
- The same idempotency key does not create two journals.
- Two parallel creates with the same key result in one journal.
- User B cannot read user A's journal, person, account, chat, or session.
- Person names `Asha` and `asha` cannot both exist for one user.
- Running balance order follows date, then `created_at`, then `_id`, including when dates tie.
- Reconciliation with a mismatch does not change account balance.
