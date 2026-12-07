import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { aiLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { ChatHistory } from '../models/ChatHistory';
import { askFinancialAssistant } from '../services/aiService';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get('/history', async (req: Request, res: Response) => {
  const messages = await ChatHistory.find({ user_id: req.user!._id })
    .sort({ created_at: 1 })
    .limit(50)
    .lean();
  return sendSuccess(res, { messages }, 'Chat history retrieved');
});

router.post(
  '/chat',
  aiLimiter,
  validateBody(z.object({ message: z.string().min(1).max(2000) })),
  async (req: Request, res: Response) => {
    const result = await askFinancialAssistant(req.user!._id as Types.ObjectId, req.body.message);
    return sendSuccess(res, result, 'AI response generated');
  }
);

router.delete('/history', async (req: Request, res: Response) => {
  await ChatHistory.deleteMany({ user_id: req.user!._id });
  return sendSuccess(res, null, 'Chat history cleared');
});

export default router;
