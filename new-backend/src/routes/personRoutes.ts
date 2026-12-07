import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, requireVerifiedEmail } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Person } from '../models/Person';
import { getPersonLedger } from '../services/accountingService';
import { AppError } from '../utils/errors';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

const personSchema = z.object({
  name: z.string().min(1).max(100),
  phone: z.string().max(20).optional(),
  email: z.string().email().max(120).optional().or(z.literal('')),
  notes: z.string().max(500).optional(),
});

router.get('/', async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = { user_id: req.user!._id, is_archived: false };
  if (req.query.search && typeof req.query.search === 'string') {
    const escaped = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.name = { $regex: escaped, $options: 'i' };
  }
  const persons = await Person.find(filter).sort({ name: 1 }).lean();
  return sendSuccess(
    res,
    { persons: persons.map((p) => ({ ...p, id: p._id.toString() })) },
    'Persons retrieved'
  );
});

router.post('/', requireVerifiedEmail, validateBody(personSchema), async (req: Request, res: Response) => {
  const normalized = req.body.name.trim().toLowerCase();
  const existing = await Person.findOne({ user_id: req.user!._id, normalized_name: normalized });
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'A counterparty with this name already exists');
  }
  const person = await Person.create({
    user_id: req.user!._id,
    name: req.body.name.trim(),
    normalized_name: normalized,
    phone: req.body.phone,
    email: req.body.email || undefined,
    notes: req.body.notes,
  });
  return sendSuccess(res, { person: { ...person.toObject(), id: person._id.toString() } }, 'Person created', 201);
});

router.get('/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'BAD_REQUEST', 'Invalid person id');
  const person = await Person.findOne({ _id: id, user_id: req.user!._id }).lean();
  if (!person) throw new AppError(404, 'NOT_FOUND', 'Person not found');
  return sendSuccess(res, { person: { ...person, id: person._id.toString() } }, 'Person retrieved');
});

router.patch('/:id', requireVerifiedEmail, validateBody(personSchema.partial()), async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'BAD_REQUEST', 'Invalid person id');
  const person = await Person.findOne({ _id: id, user_id: req.user!._id });
  if (!person) throw new AppError(404, 'NOT_FOUND', 'Person not found');

  if (req.body.name) {
    const normalized = req.body.name.trim().toLowerCase();
    const dup = await Person.findOne({ user_id: req.user!._id, normalized_name: normalized, _id: { $ne: person._id } });
    if (dup) throw new AppError(409, 'CONFLICT', 'Another counterparty with this name already exists');
    person.name = req.body.name.trim();
    person.normalized_name = normalized;
  }
  if (req.body.phone !== undefined) person.phone = req.body.phone;
  if (req.body.email !== undefined) person.email = req.body.email || undefined;
  if (req.body.notes !== undefined) person.notes = req.body.notes;
  await person.save();
  return sendSuccess(res, { person: { ...person.toObject(), id: person._id.toString() } }, 'Person updated');
});

router.delete('/:id', requireVerifiedEmail, async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'BAD_REQUEST', 'Invalid person id');
  const person = await Person.findOneAndUpdate(
    { _id: id, user_id: req.user!._id },
    { $set: { is_archived: true } },
    { new: true }
  );
  if (!person) throw new AppError(404, 'NOT_FOUND', 'Person not found');
  return sendSuccess(res, null, 'Person archived');
});

router.get('/:id/ledger', async (req: Request, res: Response) => {
  const ledger = await getPersonLedger(req.user!._id as Types.ObjectId, String(req.params.id));
  return sendSuccess(res, ledger, 'Person ledger retrieved');
});

export default router;
