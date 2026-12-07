"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const auth_1 = require("../middleware/auth");
const rateLimit_1 = require("../middleware/rateLimit");
const validate_1 = require("../middleware/validate");
const ChatHistory_1 = require("../models/ChatHistory");
const aiService_1 = require("../services/aiService");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.get('/history', async (req, res) => {
    const messages = await ChatHistory_1.ChatHistory.find({ user_id: req.user._id })
        .sort({ created_at: 1 })
        .limit(50)
        .lean();
    return (0, response_1.sendSuccess)(res, { messages }, 'Chat history retrieved');
});
router.post('/chat', rateLimit_1.aiLimiter, (0, validate_1.validateBody)(zod_1.z.object({ message: zod_1.z.string().min(1).max(2000) })), async (req, res) => {
    const result = await (0, aiService_1.askFinancialAssistant)(req.user._id, req.body.message);
    return (0, response_1.sendSuccess)(res, result, 'AI response generated');
});
router.delete('/history', async (req, res) => {
    await ChatHistory_1.ChatHistory.deleteMany({ user_id: req.user._id });
    return (0, response_1.sendSuccess)(res, null, 'Chat history cleared');
});
exports.default = router;
//# sourceMappingURL=aiRoutes.js.map