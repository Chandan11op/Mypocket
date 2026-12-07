"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.askFinancialAssistant = askFinancialAssistant;
const env_1 = require("../config/env");
const ChatHistory_1 = require("../models/ChatHistory");
const accountingService_1 = require("./accountingService");
const errors_1 = require("../utils/errors");
async function askFinancialAssistant(userId, prompt) {
    if (!env_1.env.AI_PROVIDER_API_KEY) {
        throw new errors_1.AppError(503, 'AI_NOT_CONFIGURED', 'AI assistant is not configured on the server');
    }
    const summary = await (0, accountingService_1.getDashboardSummary)(userId);
    await ChatHistory_1.ChatHistory.create({ user_id: userId, role: 'user', content: prompt });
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
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${env_1.env.AI_MODEL}:generateContent?key=${env_1.env.AI_PROVIDER_API_KEY}`;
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
            throw new errors_1.AppError(502, 'INTERNAL', 'AI provider returned an error');
        }
        const data = (await response.json());
        const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'I could not generate a response.';
        await ChatHistory_1.ChatHistory.create({ user_id: userId, role: 'assistant', content: reply });
        return { reply, context_snapshot: { current_balance: summary.current_balance, net_worth: summary.net_worth } };
    }
    catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
            throw new errors_1.AppError(504, 'AI_TIMEOUT', 'AI provider timed out');
        }
        if (err instanceof errors_1.AppError)
            throw err;
        throw new errors_1.AppError(502, 'INTERNAL', 'Failed to contact AI provider');
    }
    finally {
        clearTimeout(timeout);
    }
}
//# sourceMappingURL=aiService.js.map