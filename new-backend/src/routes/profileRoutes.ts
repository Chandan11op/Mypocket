import { Router, Request, Response } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { User } from '../models/User';
import { UserSettings } from '../models/UserSettings';
import { Session } from '../models/Session';
import { AppError } from '../utils/errors';
import { sendSuccess } from '../utils/response';

export const profileRouter = Router();
export const settingsRouter = Router();

profileRouter.use(authenticate);
settingsRouter.use(authenticate);

profileRouter.get('/', (req: Request, res: Response) => {
  return sendSuccess(res, { user: req.user!.toSafeJSON() }, 'Profile retrieved');
});

profileRouter.patch(
  '/',
  validateBody(
    z.object({
      full_name: z.string().min(1).max(100).optional(),
      username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/).optional(),
      date_of_birth: z.string().optional(),
      profile_photo_url: z.string().url().max(500).nullable().optional(),
      timezone: z.string().max(60).optional(),
    })
  ),
  async (req: Request, res: Response) => {
    const user = req.user!;
    if (req.body.full_name !== undefined) user.full_name = req.body.full_name;
    if (req.body.username !== undefined) user.username = req.body.username.toLowerCase();
    if (req.body.date_of_birth !== undefined) user.date_of_birth = new Date(req.body.date_of_birth);
    if (req.body.profile_photo_url !== undefined) user.profile_photo_url = req.body.profile_photo_url;
    if (req.body.timezone !== undefined) user.timezone = req.body.timezone;
    await user.save();
    return sendSuccess(res, { user: user.toSafeJSON() }, 'Profile updated');
  }
);

profileRouter.put(
  '/password',
  validateBody(
    z.object({
      current_password: z.string().min(1),
      new_password: z.string().min(8).max(128),
    })
  ),
  async (req: Request, res: Response) => {
    const user = await User.findById(req.user!._id).select('+password_hash');
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

    const valid = await argon2.verify(user.password_hash, req.body.current_password);
    if (!valid) throw new AppError(401, 'UNAUTHENTICATED', 'Current password is incorrect');

    user.password_hash = await argon2.hash(req.body.new_password, { type: argon2.argon2id });
    user.token_version += 1;
    await user.save();

    await Session.updateMany(
      { user_id: user._id, _id: { $ne: req.sessionId }, revoked_at: null },
      { $set: { revoked_at: new Date() } }
    );

    return sendSuccess(res, null, 'Password updated successfully');
  }
);

profileRouter.delete(
  '/',
  validateBody(z.object({ current_password: z.string().min(1), confirmation: z.literal('DELETE') })),
  async (req: Request, res: Response) => {
    const user = await User.findById(req.user!._id).select('+password_hash');
    if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

    const valid = await argon2.verify(user.password_hash, req.body.current_password);
    if (!valid) throw new AppError(401, 'UNAUTHENTICATED', 'Password is incorrect');

    user.status = 'deleted';
    user.token_version += 1;
    await user.save();
    await Session.updateMany({ user_id: user._id, revoked_at: null }, { $set: { revoked_at: new Date() } });

    return sendSuccess(res, null, 'Account deleted');
  }
);

settingsRouter.get('/', async (req: Request, res: Response) => {
  let settings = await UserSettings.findOne({ user_id: req.user!._id }).lean();
  if (!settings) {
    const created = await UserSettings.create({ user_id: req.user!._id });
    settings = created.toObject() as never;
  }
  return sendSuccess(res, { settings }, 'Settings retrieved');
});

settingsRouter.put(
  '/',
  validateBody(
    z.object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      currency: z.literal('INR').optional(),
      date_format: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']).optional(),
      theme_color: z.string().max(20).optional(),
      compact_mode: z.boolean().optional(),
      notify_security: z.boolean().optional(),
    })
  ),
  async (req: Request, res: Response) => {
    const settings = await UserSettings.findOneAndUpdate(
      { user_id: req.user!._id },
      { $set: req.body },
      { new: true, upsert: true }
    ).lean();
    return sendSuccess(res, { settings }, 'Settings updated');
  }
);
