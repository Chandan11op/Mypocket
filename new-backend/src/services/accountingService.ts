import crypto from 'crypto';
import { Types } from 'mongoose';
import { Account, IAccount } from '../models/Account';
import { JournalEntry, IJournalEntry, TransactionType } from '../models/JournalEntry';
import { Person } from '../models/Person';
import { AuditLog } from '../models/AuditLog';
import { AppError } from '../utils/errors';
import { fromPaise, toPaise } from '../utils/money';

export interface JournalLineInput {
  account_id: string;
  debit_paise: number;
  credit_paise: number;
  memo?: string;
}

export interface PostJournalInput {
  userId: Types.ObjectId;
  date: Date;
  transaction_type: TransactionType;
  description: string;
  notes?: string;
  person_id?: string;
  lines: JournalLineInput[];
  idempotency_key?: string;
  replaces_entry_id?: Types.ObjectId;
}

function hashRequest(input: Omit<PostJournalInput, 'userId' | 'idempotency_key' | 'replaces_entry_id'>): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        date: input.date.toISOString(),
        transaction_type: input.transaction_type,
        description: input.description,
        notes: input.notes || '',
        person_id: input.person_id || '',
        lines: input.lines,
      })
    )
    .digest('hex');
}

export async function postJournalEntry(input: PostJournalInput): Promise<IJournalEntry> {
  const reqHash = hashRequest(input);

  if (input.idempotency_key) {
    const existing = await JournalEntry.findOne({
      user_id: input.userId,
      idempotency_key: input.idempotency_key,
    });
    if (existing) {
      if (existing.request_hash && existing.request_hash !== reqHash) {
        throw new AppError(409, 'CONFLICT', 'Idempotency-Key reused with a different request body');
      }
      return existing;
    }
  }

  if (!input.lines || input.lines.length < 2) {
    throw new AppError(422, 'VALIDATION_ERROR', 'A journal entry must have at least 2 lines');
  }

  let totalDebits = 0;
  let totalCredits = 0;
  for (const line of input.lines) {
    if (!Number.isInteger(line.debit_paise) || !Number.isInteger(line.credit_paise) || line.debit_paise < 0 || line.credit_paise < 0) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Line amounts must be non-negative integers in paise');
    }
    if ((line.debit_paise > 0 && line.credit_paise > 0) || (line.debit_paise === 0 && line.credit_paise === 0)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Each line must have either debit or credit > 0, not both or neither');
    }
    totalDebits += line.debit_paise;
    totalCredits += line.credit_paise;
  }

  if (totalDebits !== totalCredits || totalDebits <= 0) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Total debits must equal total credits and be greater than zero');
  }

  const accountIds = [...new Set(input.lines.map((l) => l.account_id))];
  const accounts = await Account.find({
    _id: { $in: accountIds.map((id) => new Types.ObjectId(id)) },
    user_id: input.userId,
  });
  if (accounts.length !== accountIds.length) {
    throw new AppError(404, 'NOT_FOUND', 'One or more accounts not found');
  }

  let personName: string | undefined;
  let personObjectId: Types.ObjectId | undefined;
  if (input.person_id) {
    if (!Types.ObjectId.isValid(input.person_id)) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid person_id');
    }
    const person = await Person.findOne({ _id: input.person_id, user_id: input.userId });
    if (!person) {
      throw new AppError(404, 'NOT_FOUND', 'Person not found');
    }
    personObjectId = person._id as Types.ObjectId;
    personName = person.name;
  }

  const entry = await JournalEntry.create({
    user_id: input.userId,
    date: input.date,
    transaction_type: input.transaction_type,
    status: 'POSTED',
    description: input.description,
    notes: input.notes,
    person_id: personObjectId,
    person_name: personName,
    lines: input.lines.map((l) => ({
      account_id: new Types.ObjectId(l.account_id),
      debit_paise: l.debit_paise,
      credit_paise: l.credit_paise,
      memo: l.memo,
    })),
    replaces_entry_id: input.replaces_entry_id,
    idempotency_key: input.idempotency_key,
    request_hash: reqHash,
  });

  return entry;
}

export async function reverseJournalEntry(
  userId: Types.ObjectId,
  entryId: string,
  reason?: string
): Promise<{ original: IJournalEntry; reversal: IJournalEntry }> {
  if (!Types.ObjectId.isValid(entryId)) {
    throw new AppError(400, 'BAD_REQUEST', 'Invalid journal entry id');
  }

  const original = await JournalEntry.findOne({ _id: entryId, user_id: userId });
  if (!original) {
    throw new AppError(404, 'NOT_FOUND', 'Journal entry not found');
  }
  if (original.status === 'REVERSED') {
    throw new AppError(409, 'CONFLICT', 'Journal entry is already reversed');
  }

  const reversal = await JournalEntry.create({
    user_id: userId,
    date: new Date(),
    transaction_type: 'REVERSAL',
    status: 'POSTED',
    description: reason ? `Reversal: ${reason}` : `Reversal of: ${original.description}`,
    notes: original.notes,
    person_id: original.person_id,
    person_name: original.person_name,
    lines: original.lines.map((l) => ({
      account_id: l.account_id,
      debit_paise: l.credit_paise,
      credit_paise: l.debit_paise,
      memo: l.memo,
    })),
    reverses_entry_id: original._id as Types.ObjectId,
  });

  original.status = 'REVERSED';
  original.reversed_by_entry_id = reversal._id as Types.ObjectId;
  await original.save();

  await AuditLog.create({
    user_id: userId,
    event: 'JOURNAL_REVERSED',
    metadata: { original_id: original._id.toString(), reversal_id: reversal._id.toString() },
  });

  return { original, reversal };
}

export async function replaceJournalEntry(
  userId: Types.ObjectId,
  entryId: string,
  newInput: Omit<PostJournalInput, 'userId' | 'replaces_entry_id'>
): Promise<{ reversal: IJournalEntry; replacement: IJournalEntry }> {
  const { original, reversal } = await reverseJournalEntry(userId, entryId, 'Replaced by edited entry');
  const replacement = await postJournalEntry({
    ...newInput,
    userId,
    replaces_entry_id: original._id as Types.ObjectId,
  });
  return { reversal, replacement };
}

export async function getAccountBalances(userId: Types.ObjectId): Promise<Map<string, number>> {
  const accounts = await Account.find({ user_id: userId });
  const accountMap = new Map<string, IAccount>();
  for (const acc of accounts) {
    accountMap.set(acc._id.toString(), acc);
  }

  const entries = await JournalEntry.find({ user_id: userId, status: 'POSTED' }).lean();
  const balances = new Map<string, number>();

  for (const entry of entries) {
    for (const line of entry.lines) {
      const accId = line.account_id.toString();
      const acc = accountMap.get(accId);
      if (!acc) continue;
      const prev = balances.get(accId) || 0;
      // Normal debit balance: ASSET, EXPENSE
      // Normal credit balance: LIABILITY, EQUITY, INCOME
      const isDebitNormal = acc.account_class === 'ASSET' || acc.account_class === 'EXPENSE';
      const delta = isDebitNormal ? line.debit_paise - line.credit_paise : line.credit_paise - line.debit_paise;
      balances.set(accId, prev + delta);
    }
  }

  return balances;
}

export async function getDashboardSummary(userId: Types.ObjectId, from?: Date, to?: Date) {
  const accounts = await Account.find({ user_id: userId }).lean();
  const accountMap = new Map(accounts.map((a) => [a._id.toString(), a]));

  const dateFilter: Record<string, unknown> = { user_id: userId, status: 'POSTED' };
  if (from || to) {
    dateFilter.date = {};
    if (from) (dateFilter.date as Record<string, unknown>).$gte = from;
    if (to) (dateFilter.date as Record<string, unknown>).$lte = to;
  }

  const entries = await JournalEntry.find(dateFilter).sort({ date: 1, created_at: 1, _id: 1 }).lean();

  let totalIncomePaise = 0;
  let totalExpensePaise = 0;
  const categoryExpenses = new Map<string, number>();
  const monthlyMap = new Map<string, { income: number; expense: number }>();

  for (const entry of entries) {
    const monthKey = new Date(entry.date).toISOString().slice(0, 7);
    if (!monthlyMap.has(monthKey)) {
      monthlyMap.set(monthKey, { income: 0, expense: 0 });
    }
    const m = monthlyMap.get(monthKey)!;

    for (const line of entry.lines) {
      const acc = accountMap.get(line.account_id.toString());
      if (!acc) continue;
      if (acc.account_class === 'INCOME') {
        const net = line.credit_paise - line.debit_paise;
        totalIncomePaise += net;
        m.income += net;
      } else if (acc.account_class === 'EXPENSE') {
        const net = line.debit_paise - line.credit_paise;
        totalExpensePaise += net;
        m.expense += net;
        categoryExpenses.set(acc.name, (categoryExpenses.get(acc.name) || 0) + net);
      }
    }
  }

  // Overall net worth from all posted entries
  const allBalances = await getAccountBalances(userId);
  let totalAssetsPaise = 0;
  let totalLiabilitiesPaise = 0;
  for (const acc of accounts) {
    const bal = allBalances.get(acc._id.toString()) || 0;
    if (acc.account_class === 'ASSET') totalAssetsPaise += bal;
    if (acc.account_class === 'LIABILITY') totalLiabilitiesPaise += bal;
  }

  const currentBalancePaise = totalIncomePaise - totalExpensePaise;
  const netWorthPaise = totalAssetsPaise - totalLiabilitiesPaise;

  const topCategories = Array.from(categoryExpenses.entries())
    .map(([name, paise]) => ({ name, amount: fromPaise(paise), amount_paise: paise }))
    .sort((a, b) => b.amount_paise - a.amount_paise)
    .slice(0, 6);

  const monthlySeries = Array.from(monthlyMap.entries()).map(([month, vals]) => ({
    month,
    income: fromPaise(vals.income),
    expense: fromPaise(vals.expense),
    surplus: fromPaise(vals.income - vals.expense),
  }));

  const recentTransactions = entries
    .slice(-8)
    .reverse()
    .map((e) => {
      const amountPaise = e.lines.reduce((s, l) => s + l.debit_paise, 0);
      return {
        id: e._id.toString(),
        date: e.date,
        transaction_type: e.transaction_type,
        description: e.description,
        person_name: e.person_name || null,
        amount: fromPaise(amountPaise),
        status: e.status,
      };
    });

  return {
    current_balance: fromPaise(currentBalancePaise),
    total_income: fromPaise(totalIncomePaise),
    total_expenses: fromPaise(totalExpensePaise),
    net_cash_flow: fromPaise(currentBalancePaise),
    total_assets: fromPaise(totalAssetsPaise),
    total_liabilities: fromPaise(totalLiabilitiesPaise),
    net_worth: fromPaise(netWorthPaise),
    top_categories: topCategories,
    monthly_series: monthlySeries,
    recent_transactions: recentTransactions,
  };
}

export async function getLedgerStatement(
  userId: Types.ObjectId,
  options: { from?: Date; to?: Date; accountId?: string }
) {
  const accounts = await Account.find({ user_id: userId }).lean();
  const accountMap = new Map(accounts.map((a) => [a._id.toString(), a]));

  const query: Record<string, unknown> = { user_id: userId, status: 'POSTED' };
  if (options.accountId && Types.ObjectId.isValid(options.accountId)) {
    query['lines.account_id'] = new Types.ObjectId(options.accountId);
  }

  const allEntries = await JournalEntry.find(query).sort({ date: 1, created_at: 1, _id: 1 }).lean();

  let runningBalancePaise = 0;
  let openingBalancePaise = 0;
  const rows: Array<{
    id: string;
    date: Date;
    transaction_type: string;
    description: string;
    person_name: string | null;
    debit: string;
    credit: string;
    running_balance: string;
  }> = [];

  for (const entry of allEntries) {
    let delta = 0;
    let debit = 0;
    let credit = 0;

    for (const line of entry.lines) {
      if (options.accountId && line.account_id.toString() !== options.accountId) continue;
      const acc = accountMap.get(line.account_id.toString());
      if (!acc) continue;

      if (options.accountId) {
        const isDebitNormal = acc.account_class === 'ASSET' || acc.account_class === 'EXPENSE';
        delta += isDebitNormal ? line.debit_paise - line.credit_paise : line.credit_paise - line.debit_paise;
        debit += line.debit_paise;
        credit += line.credit_paise;
      } else {
        if (acc.account_class === 'INCOME') {
          delta += line.credit_paise - line.debit_paise;
          credit += line.credit_paise;
        } else if (acc.account_class === 'EXPENSE') {
          delta -= line.debit_paise - line.credit_paise;
          debit += line.debit_paise;
        }
      }
    }

    const entryDate = new Date(entry.date);
    if (options.from && entryDate < options.from) {
      runningBalancePaise += delta;
      openingBalancePaise = runningBalancePaise;
      continue;
    }
    if (options.to && entryDate > options.to) {
      continue;
    }

    runningBalancePaise += delta;
    rows.push({
      id: entry._id.toString(),
      date: entry.date,
      transaction_type: entry.transaction_type,
      description: entry.description,
      person_name: entry.person_name || null,
      debit: fromPaise(debit),
      credit: fromPaise(credit),
      running_balance: fromPaise(runningBalancePaise),
    });
  }

  return {
    opening_balance: fromPaise(openingBalancePaise),
    closing_balance: fromPaise(runningBalancePaise),
    entries: rows,
  };
}

export async function getPersonLedger(userId: Types.ObjectId, personId: string) {
  if (!Types.ObjectId.isValid(personId)) {
    throw new AppError(400, 'BAD_REQUEST', 'Invalid person id');
  }
  const person = await Person.findOne({ _id: personId, user_id: userId }).lean();
  if (!person) {
    throw new AppError(404, 'NOT_FOUND', 'Person not found');
  }

  const entries = await JournalEntry.find({
    user_id: userId,
    person_id: new Types.ObjectId(personId),
    status: 'POSTED',
  })
    .sort({ date: 1, created_at: 1, _id: 1 })
    .lean();

  let totalReceivedPaise = 0;
  let totalPaidPaise = 0;

  const rows = entries.map((e) => {
    const amountPaise = e.lines.reduce((s, l) => s + l.debit_paise, 0);
    const isReceived = e.transaction_type === 'INCOME' || e.transaction_type === 'BORROW' || e.transaction_type === 'RECEIVABLE_PAYMENT';
    if (isReceived) {
      totalReceivedPaise += amountPaise;
    } else {
      totalPaidPaise += amountPaise;
    }
    return {
      id: e._id.toString(),
      date: e.date,
      transaction_type: e.transaction_type,
      description: e.description,
      direction: isReceived ? 'RECEIVED' : 'PAID',
      amount: fromPaise(amountPaise),
      net_balance: fromPaise(totalReceivedPaise - totalPaidPaise),
    };
  });

  return {
    person: { id: person._id.toString(), name: person.name, phone: person.phone, email: person.email },
    total_received: fromPaise(totalReceivedPaise),
    total_paid: fromPaise(totalPaidPaise),
    net_balance: fromPaise(totalReceivedPaise - totalPaidPaise),
    entries: rows,
  };
}

export function parseAmountToPaise(amount: string | number): number {
  try {
    const p = toPaise(amount);
    if (p <= 0) throw new Error('Amount must be greater than zero');
    return p;
  } catch (err) {
    throw new AppError(422, 'VALIDATION_ERROR', err instanceof Error ? err.message : 'Invalid amount');
  }
}
