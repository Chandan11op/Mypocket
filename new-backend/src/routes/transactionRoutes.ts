import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, requireVerifiedEmail } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Account } from '../models/Account';
import { JournalEntry } from '../models/JournalEntry';
import {
  parseAmountToPaise,
  postJournalEntry,
  replaceJournalEntry,
  reverseJournalEntry,
} from '../services/accountingService';
import { AppError } from '../utils/errors';
import { fromPaise } from '../utils/money';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

const createTransactionSchema = z.object({
  type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
  amount: z.union([z.string(), z.number()]),
  date: z.string(),
  description: z.string().min(1).max(250),
  notes: z.string().max(2000).optional(),
  person_id: z.string().optional(),
  account_id: z.string().optional(),
  category_account_id: z.string().optional(),
});

async function buildLinesForSimpleTransaction(
  userId: Types.ObjectId,
  body: z.infer<typeof createTransactionSchema>
) {
  const paise = parseAmountToPaise(body.amount);
  const cashAcc = body.account_id
    ? await Account.findOne({ _id: body.account_id, user_id: userId })
    : await Account.findOne({ user_id: userId, account_class: 'ASSET', is_active: true }).sort({ is_system: -1 });

  if (!cashAcc) throw new AppError(404, 'NOT_FOUND', 'Asset account not found');

  if (body.type === 'INCOME') {
    const incAcc = body.category_account_id
      ? await Account.findOne({ _id: body.category_account_id, user_id: userId })
      : await Account.findOne({ user_id: userId, account_class: 'INCOME', is_active: true });
    if (!incAcc) throw new AppError(404, 'NOT_FOUND', 'Income account not found');
    return [
      { account_id: cashAcc._id.toString(), debit_paise: paise, credit_paise: 0 },
      { account_id: incAcc._id.toString(), debit_paise: 0, credit_paise: paise },
    ];
  }

  if (body.type === 'EXPENSE') {
    const expAcc = body.category_account_id
      ? await Account.findOne({ _id: body.category_account_id, user_id: userId })
      : await Account.findOne({ user_id: userId, account_class: 'EXPENSE', is_active: true });
    if (!expAcc) throw new AppError(404, 'NOT_FOUND', 'Expense account not found');
    return [
      { account_id: expAcc._id.toString(), debit_paise: paise, credit_paise: 0 },
      { account_id: cashAcc._id.toString(), debit_paise: 0, credit_paise: paise },
    ];
  }

  // TRANSFER
  if (!body.category_account_id) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Destination account (category_account_id) is required for transfer');
  }
  const destAcc = await Account.findOne({ _id: body.category_account_id, user_id: userId });
  if (!destAcc) throw new AppError(404, 'NOT_FOUND', 'Destination account not found');
  return [
    { account_id: destAcc._id.toString(), debit_paise: paise, credit_paise: 0 },
    { account_id: cashAcc._id.toString(), debit_paise: 0, credit_paise: paise },
  ];
}

function formatEntry(e: {
  _id: Types.ObjectId;
  date: Date;
  transaction_type: string;
  status: string;
  description: string;
  notes?: string;
  person_id?: Types.ObjectId;
  person_name?: string;
  lines: Array<{ account_id: Types.ObjectId; debit_paise: number; credit_paise: number; memo?: string }>;
  created_at: Date;
}) {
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
    amount: fromPaise(amountPaise),
    created_at: e.created_at,
  };
}

router.get('/', async (req: Request, res: Response) => {
  const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
  const filter: Record<string, unknown> = { user_id: req.user!._id };

  if (req.query.status) filter.status = req.query.status;
  if (req.query.type) filter.transaction_type = req.query.type;
  if (req.query.person_id && Types.ObjectId.isValid(req.query.person_id as string)) {
    filter.person_id = new Types.ObjectId(req.query.person_id as string);
  }
  if (req.query.search && typeof req.query.search === 'string') {
    const escaped = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.description = { $regex: escaped, $options: 'i' };
  }
  if (req.query.from || req.query.to) {
    filter.date = {};
    if (req.query.from) (filter.date as Record<string, unknown>).$gte = new Date(req.query.from as string);
    if (req.query.to) (filter.date as Record<string, unknown>).$lte = new Date(req.query.to as string);
  }

  const [items, total] = await Promise.all([
    JournalEntry.find(filter)
      .sort({ date: -1, created_at: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    JournalEntry.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    { transactions: items.map((e) => formatEntry(e as never)) },
    'Transactions retrieved',
    200,
    { page, limit, total, pages: Math.ceil(total / limit) }
  );
});

router.post('/', requireVerifiedEmail, validateBody(createTransactionSchema), async (req: Request, res: Response) => {
  const userId = req.user!._id as Types.ObjectId;
  const lines = await buildLinesForSimpleTransaction(userId, req.body);
  const idempotencyKey = req.headers['idempotency-key'] as string | undefined;

  const entry = await postJournalEntry({
    userId,
    date: new Date(req.body.date),
    transaction_type: req.body.type,
    description: req.body.description,
    notes: req.body.notes,
    person_id: req.body.person_id,
    lines,
    idempotency_key: idempotencyKey,
  });

  return sendSuccess(res, { transaction: formatEntry(entry as never) }, 'Transaction created successfully', 201);
});

router.get('/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'BAD_REQUEST', 'Invalid transaction id');
  const entry = await JournalEntry.findOne({ _id: id, user_id: req.user!._id }).lean();
  if (!entry) throw new AppError(404, 'NOT_FOUND', 'Transaction not found');
  return sendSuccess(res, { transaction: formatEntry(entry as never) }, 'Transaction retrieved');
});

router.put('/:id', requireVerifiedEmail, validateBody(createTransactionSchema), async (req: Request, res: Response) => {
  const userId = req.user!._id as Types.ObjectId;
  const lines = await buildLinesForSimpleTransaction(userId, req.body);
  const { replacement } = await replaceJournalEntry(userId, String(req.params.id), {
    date: new Date(req.body.date),
    transaction_type: req.body.type,
    description: req.body.description,
    notes: req.body.notes,
    person_id: req.body.person_id,
    lines,
  });
  return sendSuccess(res, { transaction: formatEntry(replacement as never) }, 'Transaction replaced via reversal');
});

router.delete('/:id', requireVerifiedEmail, async (req: Request, res: Response) => {
  const { reversal } = await reverseJournalEntry(req.user!._id as Types.ObjectId, String(req.params.id), 'User deleted transaction');
  return sendSuccess(res, { reversal_id: reversal._id.toString() }, 'Transaction reversed');
});

export default router;
