import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { authenticate, requireVerifiedEmail } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Account } from '../models/Account';
import { getAccountBalances } from '../services/accountingService';
import { AppError } from '../utils/errors';
import { fromPaise } from '../utils/money';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

const createAccountSchema = z.object({
  name: z.string().min(1).max(100),
  account_class: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE']),
  account_type: z.enum(['CASH', 'BANK', 'WALLET', 'RECEIVABLE', 'INVESTMENT', 'CREDIT_CARD', 'LOAN', 'PAYABLE', 'EQUITY', 'INCOME', 'EXPENSE']),
  institution_name: z.string().max(100).optional(),
  description: z.string().max(500).optional(),
});

router.get('/', async (req: Request, res: Response) => {
  const accounts = await Account.find({ user_id: req.user!._id }).sort({ account_class: 1, name: 1 }).lean();
  const balances = await getAccountBalances(req.user!._id as never);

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
    balance: fromPaise(balances.get(a._id.toString()) || 0),
  }));

  return sendSuccess(res, { accounts: data }, 'Accounts retrieved');
});

router.post('/', requireVerifiedEmail, validateBody(createAccountSchema), async (req: Request, res: Response) => {
  const account = await Account.create({
    user_id: req.user!._id,
    ...req.body,
    currency: 'INR',
    is_active: true,
    is_system: false,
  });
  return sendSuccess(res, { account: { ...account.toObject(), id: account._id.toString(), balance: '0.00' } }, 'Account created', 201);
});

router.get('/:id', async (req: Request, res: Response) => {
  const account = await Account.findOne({ _id: req.params.id, user_id: req.user!._id }).lean();
  if (!account) throw new AppError(404, 'NOT_FOUND', 'Account not found');
  const balances = await getAccountBalances(req.user!._id as never);
  return sendSuccess(
    res,
    { account: { ...account, id: account._id.toString(), balance: fromPaise(balances.get(account._id.toString()) || 0) } },
    'Account retrieved'
  );
});

export default router;
