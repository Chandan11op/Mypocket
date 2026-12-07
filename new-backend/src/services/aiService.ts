import { Types } from 'mongoose';
import { env } from '../config/env';
import { ChatHistory } from '../models/ChatHistory';
import { getDashboardSummary } from './accountingService';
import { AppError } from '../utils/errors';

export async function askFinancialAssistant(userId: Types.ObjectId, prompt: string) {
  if (!env.AI_PROVIDER_API_KEY) {
    throw new AppError(503, 'AI_NOT_CONFIGURED', 'AI assistant is not configured on the server');
  }

  const summary = await getDashboardSummary(userId);

  await ChatHistory.create({ user_id: userId, role: 'user', content: prompt });

  const systemContext = [
    'You are MyPocket 2.0 Financial Assistant. Answer using ONLY the verified user figures below. Never invent numbers or perform write operations.',
    `Current Balance (Income - Expenses): INR ${summary.current_balance}`,
    `Total Income: INR ${summary.total_income}`,
    `Total Expenses: INR ${summary.total_expenses}`,
    `Net Worth (Assets - Liabilities): INR ${summary.net_worth}`,
    `Top Expense Categories: ${summary.top_categories.map((c) => `${c.name}: INR ${c.amount}`).join(', ') || 'None'}`,
  ].join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.AI_MODEL}:generateContent?key=${env.AI_PROVIDER_API_KEY}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          { role: 'user', parts: [{ text: `${systemContext}\n\nUser Question: ${prompt}` }] },
        ],
      }),
    });

    if (!response.ok) {
      throw new AppError(502, 'INTERNAL', 'AI provider returned an error');
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'I could not generate a response.';

    await ChatHistory.create({ user_id: userId, role: 'assistant', content: reply });
    return { reply, context_snapshot: { current_balance: summary.current_balance, net_worth: summary.net_worth } };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError(504, 'AI_TIMEOUT', 'AI provider timed out');
    }
    if (err instanceof AppError) throw err;
    throw new AppError(502, 'INTERNAL', 'Failed to contact AI provider');
  } finally {
    clearTimeout(timeout);
  }
}
