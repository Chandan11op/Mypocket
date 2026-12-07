"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const mongoose_1 = require("mongoose");
const zod_1 = require("zod");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const Account_1 = require("../models/Account");
const JournalEntry_1 = require("../models/JournalEntry");
const accountingService_1 = require("../services/accountingService");
const errors_1 = require("../utils/errors");
const money_1 = require("../utils/money");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
const createTransactionSchema = zod_1.z.object({
    type: zod_1.z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
    amount: zod_1.z.union([zod_1.z.string(), zod_1.z.number()]),
    date: zod_1.z.string(),
    description: zod_1.z.string().min(1).max(250),
    notes: zod_1.z.string().max(2000).optional(),
    person_id: zod_1.z.string().optional(),
    account_id: zod_1.z.string().optional(),
    category_account_id: zod_1.z.string().optional(),
});
async function buildLinesForSimpleTransaction(userId, body) {
    const paise = (0, accountingService_1.parseAmountToPaise)(body.amount);
    const cashAcc = body.account_id
        ? await Account_1.Account.findOne({ _id: body.account_id, user_id: userId })
        : await Account_1.Account.findOne({ user_id: userId, account_class: 'ASSET', is_active: true }).sort({ is_system: -1 });
    if (!cashAcc)
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Asset account not found');
    if (body.type === 'INCOME') {
        const incAcc = body.category_account_id
            ? await Account_1.Account.findOne({ _id: body.category_account_id, user_id: userId })
            : await Account_1.Account.findOne({ user_id: userId, account_class: 'INCOME', is_active: true });
        if (!incAcc)
            throw new errors_1.AppError(404, 'NOT_FOUND', 'Income account not found');
        return [
            { account_id: cashAcc._id.toString(), debit_paise: paise, credit_paise: 0 },
            { account_id: incAcc._id.toString(), debit_paise: 0, credit_paise: paise },
        ];
    }
    if (body.type === 'EXPENSE') {
        const expAcc = body.category_account_id
            ? await Account_1.Account.findOne({ _id: body.category_account_id, user_id: userId })
            : await Account_1.Account.findOne({ user_id: userId, account_class: 'EXPENSE', is_active: true });
        if (!expAcc)
            throw new errors_1.AppError(404, 'NOT_FOUND', 'Expense account not found');
        return [
            { account_id: expAcc._id.toString(), debit_paise: paise, credit_paise: 0 },
            { account_id: cashAcc._id.toString(), debit_paise: 0, credit_paise: paise },
        ];
    }
    // TRANSFER
    if (!body.category_account_id) {
        throw new errors_1.AppError(422, 'VALIDATION_ERROR', 'Destination account (category_account_id) is required for transfer');
    }
    const destAcc = await Account_1.Account.findOne({ _id: body.category_account_id, user_id: userId });
    if (!destAcc)
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Destination account not found');
    return [
        { account_id: destAcc._id.toString(), debit_paise: paise, credit_paise: 0 },
        { account_id: cashAcc._id.toString(), debit_paise: 0, credit_paise: paise },
    ];
}
function formatEntry(e) {
    const amountPaise = e.lines.reduce((s, l) => s + l.debit_paise, 0);
    return {
        id: e._id.toString(),
        date: e.date,
        transaction_type: e.transaction_type,
        status: e.status,
        description: e.description,
        notes: e.notes || null,
        person_id: e.person_id ? e.person_id.toString() : null,
        person_name: e.person_name || null,
        amount: (0, money_1.fromPaise)(amountPaise),
        created_at: e.created_at,
    };
}
router.get('/', async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10)));
    const filter = { user_id: req.user._id };
    if (req.query.status)
        filter.status = req.query.status;
    if (req.query.type)
        filter.transaction_type = req.query.type;
    if (req.query.person_id && mongoose_1.Types.ObjectId.isValid(req.query.person_id)) {
        filter.person_id = new mongoose_1.Types.ObjectId(req.query.person_id);
    }
    if (req.query.search && typeof req.query.search === 'string') {
        const escaped = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.description = { $regex: escaped, $options: 'i' };
    }
    if (req.query.from || req.query.to) {
        filter.date = {};
        if (req.query.from)
            filter.date.$gte = new Date(req.query.from);
        if (req.query.to)
            filter.date.$lte = new Date(req.query.to);
    }
    const [items, total] = await Promise.all([
        JournalEntry_1.JournalEntry.find(filter)
            .sort({ date: -1, created_at: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),
        JournalEntry_1.JournalEntry.countDocuments(filter),
    ]);
    return (0, response_1.sendSuccess)(res, { transactions: items.map((e) => formatEntry(e)) }, 'Transactions retrieved', 200, { page, limit, total, pages: Math.ceil(total / limit) });
});
router.post('/', auth_1.requireVerifiedEmail, (0, validate_1.validateBody)(createTransactionSchema), async (req, res) => {
    const userId = req.user._id;
    const lines = await buildLinesForSimpleTransaction(userId, req.body);
    const idempotencyKey = req.headers['idempotency-key'];
    const entry = await (0, accountingService_1.postJournalEntry)({
        userId,
        date: new Date(req.body.date),
        transaction_type: req.body.type,
        description: req.body.description,
        notes: req.body.notes,
        person_id: req.body.person_id,
        lines,
        idempotency_key: idempotencyKey,
    });
    return (0, response_1.sendSuccess)(res, { transaction: formatEntry(entry) }, 'Transaction created successfully', 201);
});
router.get('/:id', async (req, res) => {
    const id = String(req.params.id);
    if (!mongoose_1.Types.ObjectId.isValid(id))
        throw new errors_1.AppError(400, 'BAD_REQUEST', 'Invalid transaction id');
    const entry = await JournalEntry_1.JournalEntry.findOne({ _id: id, user_id: req.user._id }).lean();
    if (!entry)
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Transaction not found');
    return (0, response_1.sendSuccess)(res, { transaction: formatEntry(entry) }, 'Transaction retrieved');
});
router.put('/:id', auth_1.requireVerifiedEmail, (0, validate_1.validateBody)(createTransactionSchema), async (req, res) => {
    const userId = req.user._id;
    const lines = await buildLinesForSimpleTransaction(userId, req.body);
    const { replacement } = await (0, accountingService_1.replaceJournalEntry)(userId, String(req.params.id), {
        date: new Date(req.body.date),
        transaction_type: req.body.type,
        description: req.body.description,
        notes: req.body.notes,
        person_id: req.body.person_id,
        lines,
    });
    return (0, response_1.sendSuccess)(res, { transaction: formatEntry(replacement) }, 'Transaction replaced via reversal');
});
router.delete('/:id', auth_1.requireVerifiedEmail, async (req, res) => {
    const { reversal } = await (0, accountingService_1.reverseJournalEntry)(req.user._id, String(req.params.id), 'User deleted transaction');
    return (0, response_1.sendSuccess)(res, { reversal_id: reversal._id.toString() }, 'Transaction reversed');
});
exports.default = router;
//# sourceMappingURL=transactionRoutes.js.map