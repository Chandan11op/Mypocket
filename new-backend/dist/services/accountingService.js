"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.postJournalEntry = postJournalEntry;
exports.reverseJournalEntry = reverseJournalEntry;
exports.replaceJournalEntry = replaceJournalEntry;
exports.getAccountBalances = getAccountBalances;
exports.getDashboardSummary = getDashboardSummary;
exports.getLedgerStatement = getLedgerStatement;
exports.getPersonLedger = getPersonLedger;
exports.parseAmountToPaise = parseAmountToPaise;
const crypto_1 = __importDefault(require("crypto"));
const mongoose_1 = require("mongoose");
const Account_1 = require("../models/Account");
const JournalEntry_1 = require("../models/JournalEntry");
const Person_1 = require("../models/Person");
const AuditLog_1 = require("../models/AuditLog");
const errors_1 = require("../utils/errors");
const money_1 = require("../utils/money");
function hashRequest(input) {
    return crypto_1.default
        .createHash('sha256')
        .update(JSON.stringify({
        date: input.date.toISOString(),
        transaction_type: input.transaction_type,
        description: input.description,
        notes: input.notes || '',
        person_id: input.person_id || '',
        lines: input.lines,
    }))
        .digest('hex');
}
async function postJournalEntry(input) {
    const reqHash = hashRequest(input);
    if (input.idempotency_key) {
        const existing = await JournalEntry_1.JournalEntry.findOne({
            user_id: input.userId,
            idempotency_key: input.idempotency_key,
        });
        if (existing) {
            if (existing.request_hash && existing.request_hash !== reqHash) {
                throw new errors_1.AppError(409, 'CONFLICT', 'Idempotency-Key reused with a different request body');
            }
            return existing;
        }
    }
    if (!input.lines || input.lines.length < 2) {
        throw new errors_1.AppError(422, 'VALIDATION_ERROR', 'A journal entry must have at least 2 lines');
    }
    let totalDebits = 0;
    let totalCredits = 0;
    for (const line of input.lines) {
        if (!Number.isInteger(line.debit_paise) || !Number.isInteger(line.credit_paise) || line.debit_paise < 0 || line.credit_paise < 0) {
            throw new errors_1.AppError(422, 'VALIDATION_ERROR', 'Line amounts must be non-negative integers in paise');
        }
        if ((line.debit_paise > 0 && line.credit_paise > 0) || (line.debit_paise === 0 && line.credit_paise === 0)) {
            throw new errors_1.AppError(422, 'VALIDATION_ERROR', 'Each line must have either debit or credit > 0, not both or neither');
        }
        totalDebits += line.debit_paise;
        totalCredits += line.credit_paise;
    }
    if (totalDebits !== totalCredits || totalDebits <= 0) {
        throw new errors_1.AppError(422, 'VALIDATION_ERROR', 'Total debits must equal total credits and be greater than zero');
    }
    const accountIds = [...new Set(input.lines.map((l) => l.account_id))];
    const accounts = await Account_1.Account.find({
        _id: { $in: accountIds.map((id) => new mongoose_1.Types.ObjectId(id)) },
        user_id: input.userId,
    });
    if (accounts.length !== accountIds.length) {
        throw new errors_1.AppError(404, 'NOT_FOUND', 'One or more accounts not found');
    }
    let personName;
    let personObjectId;
    if (input.person_id) {
        if (!mongoose_1.Types.ObjectId.isValid(input.person_id)) {
            throw new errors_1.AppError(400, 'BAD_REQUEST', 'Invalid person_id');
        }
        const person = await Person_1.Person.findOne({ _id: input.person_id, user_id: input.userId });
        if (!person) {
            throw new errors_1.AppError(404, 'NOT_FOUND', 'Person not found');
        }
        personObjectId = person._id;
        personName = person.name;
    }
    const entry = await JournalEntry_1.JournalEntry.create({
        user_id: input.userId,
        date: input.date,
        transaction_type: input.transaction_type,
        status: 'POSTED',
        description: input.description,
        notes: input.notes,
        person_id: personObjectId,
        person_name: personName,
        lines: input.lines.map((l) => ({
            account_id: new mongoose_1.Types.ObjectId(l.account_id),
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
async function reverseJournalEntry(userId, entryId, reason) {
    if (!mongoose_1.Types.ObjectId.isValid(entryId)) {
        throw new errors_1.AppError(400, 'BAD_REQUEST', 'Invalid journal entry id');
    }
    const original = await JournalEntry_1.JournalEntry.findOne({ _id: entryId, user_id: userId });
    if (!original) {
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Journal entry not found');
    }
    if (original.status === 'REVERSED') {
        throw new errors_1.AppError(409, 'CONFLICT', 'Journal entry is already reversed');
    }
    const reversal = await JournalEntry_1.JournalEntry.create({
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
        reverses_entry_id: original._id,
    });
    original.status = 'REVERSED';
    original.reversed_by_entry_id = reversal._id;
    await original.save();
    await AuditLog_1.AuditLog.create({
        user_id: userId,
        event: 'JOURNAL_REVERSED',
        metadata: { original_id: original._id.toString(), reversal_id: reversal._id.toString() },
    });
    return { original, reversal };
}
async function replaceJournalEntry(userId, entryId, newInput) {
    const { original, reversal } = await reverseJournalEntry(userId, entryId, 'Replaced by edited entry');
    const replacement = await postJournalEntry({
        ...newInput,
        userId,
        replaces_entry_id: original._id,
    });
    return { reversal, replacement };
}
async function getAccountBalances(userId) {
    const accounts = await Account_1.Account.find({ user_id: userId });
    const accountMap = new Map();
    for (const acc of accounts) {
        accountMap.set(acc._id.toString(), acc);
    }
    const entries = await JournalEntry_1.JournalEntry.find({ user_id: userId, status: 'POSTED' }).lean();
    const balances = new Map();
    for (const entry of entries) {
        for (const line of entry.lines) {
            const accId = line.account_id.toString();
            const acc = accountMap.get(accId);
            if (!acc)
                continue;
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
async function getDashboardSummary(userId, from, to) {
    const accounts = await Account_1.Account.find({ user_id: userId }).lean();
    const accountMap = new Map(accounts.map((a) => [a._id.toString(), a]));
    const dateFilter = { user_id: userId, status: 'POSTED' };
    if (from || to) {
        dateFilter.date = {};
        if (from)
            dateFilter.date.$gte = from;
        if (to)
            dateFilter.date.$lte = to;
    }
    const entries = await JournalEntry_1.JournalEntry.find(dateFilter).sort({ date: 1, created_at: 1, _id: 1 }).lean();
    let totalIncomePaise = 0;
    let totalExpensePaise = 0;
    const categoryExpenses = new Map();
    const monthlyMap = new Map();
    for (const entry of entries) {
        const monthKey = new Date(entry.date).toISOString().slice(0, 7);
        if (!monthlyMap.has(monthKey)) {
            monthlyMap.set(monthKey, { income: 0, expense: 0 });
        }
        const m = monthlyMap.get(monthKey);
        for (const line of entry.lines) {
            const acc = accountMap.get(line.account_id.toString());
            if (!acc)
                continue;
            if (acc.account_class === 'INCOME') {
                const net = line.credit_paise - line.debit_paise;
                totalIncomePaise += net;
                m.income += net;
            }
            else if (acc.account_class === 'EXPENSE') {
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
        if (acc.account_class === 'ASSET')
            totalAssetsPaise += bal;
        if (acc.account_class === 'LIABILITY')
            totalLiabilitiesPaise += bal;
    }
    const currentBalancePaise = totalIncomePaise - totalExpensePaise;
    const netWorthPaise = totalAssetsPaise - totalLiabilitiesPaise;
    const topCategories = Array.from(categoryExpenses.entries())
        .map(([name, paise]) => ({ name, amount: (0, money_1.fromPaise)(paise), amount_paise: paise }))
        .sort((a, b) => b.amount_paise - a.amount_paise)
        .slice(0, 6);
    const monthlySeries = Array.from(monthlyMap.entries()).map(([month, vals]) => ({
        month,
        income: (0, money_1.fromPaise)(vals.income),
        expense: (0, money_1.fromPaise)(vals.expense),
        surplus: (0, money_1.fromPaise)(vals.income - vals.expense),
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
            amount: (0, money_1.fromPaise)(amountPaise),
            status: e.status,
        };
    });
    return {
        current_balance: (0, money_1.fromPaise)(currentBalancePaise),
        total_income: (0, money_1.fromPaise)(totalIncomePaise),
        total_expenses: (0, money_1.fromPaise)(totalExpensePaise),
        net_cash_flow: (0, money_1.fromPaise)(currentBalancePaise),
        total_assets: (0, money_1.fromPaise)(totalAssetsPaise),
        total_liabilities: (0, money_1.fromPaise)(totalLiabilitiesPaise),
        net_worth: (0, money_1.fromPaise)(netWorthPaise),
        top_categories: topCategories,
        monthly_series: monthlySeries,
        recent_transactions: recentTransactions,
    };
}
async function getLedgerStatement(userId, options) {
    const accounts = await Account_1.Account.find({ user_id: userId }).lean();
    const accountMap = new Map(accounts.map((a) => [a._id.toString(), a]));
    const query = { user_id: userId, status: 'POSTED' };
    if (options.accountId && mongoose_1.Types.ObjectId.isValid(options.accountId)) {
        query['lines.account_id'] = new mongoose_1.Types.ObjectId(options.accountId);
    }
    const allEntries = await JournalEntry_1.JournalEntry.find(query).sort({ date: 1, created_at: 1, _id: 1 }).lean();
    let runningBalancePaise = 0;
    let openingBalancePaise = 0;
    const rows = [];
    for (const entry of allEntries) {
        let delta = 0;
        let debit = 0;
        let credit = 0;
        for (const line of entry.lines) {
            if (options.accountId && line.account_id.toString() !== options.accountId)
                continue;
            const acc = accountMap.get(line.account_id.toString());
            if (!acc)
                continue;
            if (options.accountId) {
                const isDebitNormal = acc.account_class === 'ASSET' || acc.account_class === 'EXPENSE';
                delta += isDebitNormal ? line.debit_paise - line.credit_paise : line.credit_paise - line.debit_paise;
                debit += line.debit_paise;
                credit += line.credit_paise;
            }
            else {
                if (acc.account_class === 'INCOME') {
                    delta += line.credit_paise - line.debit_paise;
                    credit += line.credit_paise;
                }
                else if (acc.account_class === 'EXPENSE') {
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
            debit: (0, money_1.fromPaise)(debit),
            credit: (0, money_1.fromPaise)(credit),
            running_balance: (0, money_1.fromPaise)(runningBalancePaise),
        });
    }
    return {
        opening_balance: (0, money_1.fromPaise)(openingBalancePaise),
        closing_balance: (0, money_1.fromPaise)(runningBalancePaise),
        entries: rows,
    };
}
async function getPersonLedger(userId, personId) {
    if (!mongoose_1.Types.ObjectId.isValid(personId)) {
        throw new errors_1.AppError(400, 'BAD_REQUEST', 'Invalid person id');
    }
    const person = await Person_1.Person.findOne({ _id: personId, user_id: userId }).lean();
    if (!person) {
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Person not found');
    }
    const entries = await JournalEntry_1.JournalEntry.find({
        user_id: userId,
        person_id: new mongoose_1.Types.ObjectId(personId),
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
        }
        else {
            totalPaidPaise += amountPaise;
        }
        return {
            id: e._id.toString(),
            date: e.date,
            transaction_type: e.transaction_type,
            description: e.description,
            direction: isReceived ? 'RECEIVED' : 'PAID',
            amount: (0, money_1.fromPaise)(amountPaise),
            net_balance: (0, money_1.fromPaise)(totalReceivedPaise - totalPaidPaise),
        };
    });
    return {
        person: { id: person._id.toString(), name: person.name, phone: person.phone, email: person.email },
        total_received: (0, money_1.fromPaise)(totalReceivedPaise),
        total_paid: (0, money_1.fromPaise)(totalPaidPaise),
        net_balance: (0, money_1.fromPaise)(totalReceivedPaise - totalPaidPaise),
        entries: rows,
    };
}
function parseAmountToPaise(amount) {
    try {
        const p = (0, money_1.toPaise)(amount);
        if (p <= 0)
            throw new Error('Amount must be greater than zero');
        return p;
    }
    catch (err) {
        throw new errors_1.AppError(422, 'VALIDATION_ERROR', err instanceof Error ? err.message : 'Invalid amount');
    }
}
//# sourceMappingURL=accountingService.js.map