"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const Account_1 = require("../models/Account");
const accountingService_1 = require("../services/accountingService");
const errors_1 = require("../utils/errors");
const money_1 = require("../utils/money");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
const createAccountSchema = zod_1.z.object({
    name: zod_1.z.string().min(1).max(100),
    account_class: zod_1.z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE']),
    account_type: zod_1.z.enum(['CASH', 'BANK', 'WALLET', 'RECEIVABLE', 'INVESTMENT', 'CREDIT_CARD', 'LOAN', 'PAYABLE', 'EQUITY', 'INCOME', 'EXPENSE']),
    institution_name: zod_1.z.string().max(100).optional(),
    description: zod_1.z.string().max(500).optional(),
});
router.get('/', async (req, res) => {
    const accounts = await Account_1.Account.find({ user_id: req.user._id }).sort({ account_class: 1, name: 1 }).lean();
    const balances = await (0, accountingService_1.getAccountBalances)(req.user._id);
    const data = accounts.map((a) => ({
        id: a._id.toString(),
        name: a.name,
        account_class: a.account_class,
        account_type: a.account_type,
        institution_name: a.institution_name || null,
        description: a.description || null,
        currency: a.currency,
        is_active: a.is_active,
        is_system: a.is_system,
        balance: (0, money_1.fromPaise)(balances.get(a._id.toString()) || 0),
    }));
    return (0, response_1.sendSuccess)(res, { accounts: data }, 'Accounts retrieved');
});
router.post('/', auth_1.requireVerifiedEmail, (0, validate_1.validateBody)(createAccountSchema), async (req, res) => {
    const account = await Account_1.Account.create({
        user_id: req.user._id,
        ...req.body,
        currency: 'INR',
        is_active: true,
        is_system: false,
    });
    return (0, response_1.sendSuccess)(res, { account: { ...account.toObject(), id: account._id.toString(), balance: '0.00' } }, 'Account created', 201);
});
router.get('/:id', async (req, res) => {
    const account = await Account_1.Account.findOne({ _id: req.params.id, user_id: req.user._id }).lean();
    if (!account)
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Account not found');
    const balances = await (0, accountingService_1.getAccountBalances)(req.user._id);
    return (0, response_1.sendSuccess)(res, { account: { ...account, id: account._id.toString(), balance: (0, money_1.fromPaise)(balances.get(account._id.toString()) || 0) } }, 'Account retrieved');
});
exports.default = router;
//# sourceMappingURL=accountRoutes.js.map