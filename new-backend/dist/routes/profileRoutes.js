"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.settingsRouter = exports.profileRouter = void 0;
const express_1 = require("express");
const argon2_1 = __importDefault(require("argon2"));
const zod_1 = require("zod");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const User_1 = require("../models/User");
const UserSettings_1 = require("../models/UserSettings");
const Session_1 = require("../models/Session");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
exports.profileRouter = (0, express_1.Router)();
exports.settingsRouter = (0, express_1.Router)();
exports.profileRouter.use(auth_1.authenticate);
exports.settingsRouter.use(auth_1.authenticate);
exports.profileRouter.get('/', (req, res) => {
    return (0, response_1.sendSuccess)(res, { user: req.user.toSafeJSON() }, 'Profile retrieved');
});
exports.profileRouter.patch('/', (0, validate_1.validateBody)(zod_1.z.object({
    full_name: zod_1.z.string().min(1).max(100).optional(),
    username: zod_1.z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/).optional(),
    date_of_birth: zod_1.z.string().optional(),
    profile_photo_url: zod_1.z.string().url().max(500).nullable().optional(),
    timezone: zod_1.z.string().max(60).optional(),
})), async (req, res) => {
    const user = req.user;
    if (req.body.full_name !== undefined)
        user.full_name = req.body.full_name;
    if (req.body.username !== undefined)
        user.username = req.body.username.toLowerCase();
    if (req.body.date_of_birth !== undefined)
        user.date_of_birth = new Date(req.body.date_of_birth);
    if (req.body.profile_photo_url !== undefined)
        user.profile_photo_url = req.body.profile_photo_url;
    if (req.body.timezone !== undefined)
        user.timezone = req.body.timezone;
    await user.save();
    return (0, response_1.sendSuccess)(res, { user: user.toSafeJSON() }, 'Profile updated');
});
exports.profileRouter.put('/password', (0, validate_1.validateBody)(zod_1.z.object({
    current_password: zod_1.z.string().min(1),
    new_password: zod_1.z.string().min(8).max(128),
})), async (req, res) => {
    const user = await User_1.User.findById(req.user._id).select('+password_hash');
    if (!user)
        throw new errors_1.AppError(404, 'NOT_FOUND', 'User not found');
    const valid = await argon2_1.default.verify(user.password_hash, req.body.current_password);
    if (!valid)
        throw new errors_1.AppError(401, 'UNAUTHENTICATED', 'Current password is incorrect');
    user.password_hash = await argon2_1.default.hash(req.body.new_password, { type: argon2_1.default.argon2id });
    user.token_version += 1;
    await user.save();
    await Session_1.Session.updateMany({ user_id: user._id, _id: { $ne: req.sessionId }, revoked_at: null }, { $set: { revoked_at: new Date() } });
    return (0, response_1.sendSuccess)(res, null, 'Password updated successfully');
});
exports.profileRouter.delete('/', (0, validate_1.validateBody)(zod_1.z.object({ current_password: zod_1.z.string().min(1), confirmation: zod_1.z.literal('DELETE') })), async (req, res) => {
    const user = await User_1.User.findById(req.user._id).select('+password_hash');
    if (!user)
        throw new errors_1.AppError(404, 'NOT_FOUND', 'User not found');
    const valid = await argon2_1.default.verify(user.password_hash, req.body.current_password);
    if (!valid)
        throw new errors_1.AppError(401, 'UNAUTHENTICATED', 'Password is incorrect');
    user.status = 'deleted';
    user.token_version += 1;
    await user.save();
    await Session_1.Session.updateMany({ user_id: user._id, revoked_at: null }, { $set: { revoked_at: new Date() } });
    return (0, response_1.sendSuccess)(res, null, 'Account deleted');
});
exports.settingsRouter.get('/', async (req, res) => {
    let settings = await UserSettings_1.UserSettings.findOne({ user_id: req.user._id }).lean();
    if (!settings) {
        const created = await UserSettings_1.UserSettings.create({ user_id: req.user._id });
        settings = created.toObject();
    }
    return (0, response_1.sendSuccess)(res, { settings }, 'Settings retrieved');
});
exports.settingsRouter.put('/', (0, validate_1.validateBody)(zod_1.z.object({
    theme: zod_1.z.enum(['light', 'dark', 'system']).optional(),
    currency: zod_1.z.literal('INR').optional(),
    date_format: zod_1.z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']).optional(),
    theme_color: zod_1.z.string().max(20).optional(),
    compact_mode: zod_1.z.boolean().optional(),
    notify_security: zod_1.z.boolean().optional(),
})), async (req, res) => {
    const settings = await UserSettings_1.UserSettings.findOneAndUpdate({ user_id: req.user._id }, { $set: req.body }, { new: true, upsert: true }).lean();
    return (0, response_1.sendSuccess)(res, { settings }, 'Settings updated');
});
//# sourceMappingURL=profileRoutes.js.map