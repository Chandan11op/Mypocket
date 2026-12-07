"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashToken = hashToken;
exports.generateRandomToken = generateRandomToken;
exports.signAccessToken = signAccessToken;
exports.registerUser = registerUser;
exports.verifyEmail = verifyEmail;
exports.loginUser = loginUser;
exports.rotateRefreshToken = rotateRefreshToken;
exports.logoutSession = logoutSession;
exports.logoutAllSessions = logoutAllSessions;
exports.requestPasswordReset = requestPasswordReset;
exports.resetPassword = resetPassword;
const crypto_1 = __importDefault(require("crypto"));
const argon2_1 = __importDefault(require("argon2"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const mongoose_1 = require("mongoose");
const env_1 = require("../config/env");
const User_1 = require("../models/User");
const Session_1 = require("../models/Session");
const Token_1 = require("../models/Token");
const Account_1 = require("../models/Account");
const UserSettings_1 = require("../models/UserSettings");
const AuditLog_1 = require("../models/AuditLog");
const errors_1 = require("../utils/errors");
const emailService_1 = require("./emailService");
const DEFAULT_ACCOUNTS = [
    { name: "Owner's Equity", account_class: 'EQUITY', account_type: 'EQUITY', is_system: true },
    { name: 'Cash Wallet', account_class: 'ASSET', account_type: 'CASH', is_system: true },
    { name: 'Salary Income', account_class: 'INCOME', account_type: 'INCOME', is_system: false },
    { name: 'Other Income', account_class: 'INCOME', account_type: 'INCOME', is_system: false },
    { name: 'Food & Dining', account_class: 'EXPENSE', account_type: 'EXPENSE', is_system: false },
    { name: 'Travel & Transport', account_class: 'EXPENSE', account_type: 'EXPENSE', is_system: false },
    { name: 'Bills & Utilities', account_class: 'EXPENSE', account_type: 'EXPENSE', is_system: false },
    { name: 'Shopping', account_class: 'EXPENSE', account_type: 'EXPENSE', is_system: false },
    { name: 'General Expense', account_class: 'EXPENSE', account_type: 'EXPENSE', is_system: false },
];
function hashToken(raw) {
    return crypto_1.default.createHash('sha256').update(raw).digest('hex');
}
function generateRandomToken() {
    return crypto_1.default.randomBytes(32).toString('hex');
}
function signAccessToken(user, sessionId, clientType) {
    return jsonwebtoken_1.default.sign({
        sub: user._id.toString(),
        sid: sessionId,
        tv: user.token_version,
        client: clientType,
    }, env_1.env.JWT_ACCESS_SECRET, { expiresIn: env_1.env.ACCESS_TOKEN_TTL });
}
function parseTtlMs(ttl) {
    const match = ttl.match(/^(\d+)([smhd])$/);
    if (!match)
        return 30 * 24 * 60 * 60 * 1000;
    const val = parseInt(match[1], 10);
    const unit = match[2];
    const mult = unit === 's' ? 1000 : unit === 'm' ? 60000 : unit === 'h' ? 3600000 : 86400000;
    return val * mult;
}
async function registerUser(input) {
    const normalizedMobile = input.mobile_number.replace(/\D/g, '');
    const existing = await User_1.User.findOne({
        $or: [
            { mobile_number: normalizedMobile },
            { username: input.username.toLowerCase() },
            { email: input.email.toLowerCase() },
        ],
    });
    if (existing) {
        throw new errors_1.AppError(409, 'CONFLICT', 'User with this mobile number, username, or email already exists');
    }
    const password_hash = await argon2_1.default.hash(input.password, { type: argon2_1.default.argon2id });
    const user = await User_1.User.create({
        mobile_number: normalizedMobile,
        username: input.username.toLowerCase(),
        email: input.email.toLowerCase(),
        full_name: input.full_name,
        date_of_birth: new Date(input.date_of_birth),
        password_hash,
        email_verified_at: null,
    });
    await Account_1.Account.insertMany(DEFAULT_ACCOUNTS.map((acc) => ({
        user_id: user._id,
        ...acc,
        currency: 'INR',
        is_active: true,
    })));
    await UserSettings_1.UserSettings.create({ user_id: user._id });
    const rawToken = generateRandomToken();
    await Token_1.EmailVerificationToken.create({
        user_id: user._id,
        token_hash: hashToken(rawToken),
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    await emailService_1.emailService.send({
        to: user.email,
        subject: 'Verify your MyPocket 2.0 email',
        text: `Your verification token is: ${rawToken}`,
    }, { token: rawToken, type: 'email_verification' });
    await AuditLog_1.AuditLog.create({ user_id: user._id, event: 'USER_REGISTERED' });
    return { user: user.toSafeJSON(), verificationToken: env_1.env.NODE_ENV === 'test' ? rawToken : undefined };
}
async function verifyEmail(rawToken) {
    const tokenDoc = await Token_1.EmailVerificationToken.findOne({
        token_hash: hashToken(rawToken),
        used_at: null,
        expires_at: { $gt: new Date() },
    });
    if (!tokenDoc) {
        throw new errors_1.AppError(400, 'BAD_REQUEST', 'Invalid or expired verification token');
    }
    const user = await User_1.User.findById(tokenDoc.user_id);
    if (!user || user.status !== 'active') {
        throw new errors_1.AppError(404, 'NOT_FOUND', 'User not found');
    }
    tokenDoc.used_at = new Date();
    await tokenDoc.save();
    if (user.pending_email) {
        user.email = user.pending_email;
        user.pending_email = null;
    }
    user.email_verified_at = new Date();
    await user.save();
    await AuditLog_1.AuditLog.create({ user_id: user._id, event: 'EMAIL_VERIFIED' });
    return user.toSafeJSON();
}
async function loginUser(input) {
    const id = input.identifier.trim().toLowerCase();
    const digits = input.identifier.replace(/\D/g, '');
    const user = await User_1.User.findOne({
        status: 'active',
        $or: [{ email: id }, { username: id }, ...(digits ? [{ mobile_number: digits }] : [])],
    }).select('+password_hash');
    if (!user) {
        throw new errors_1.AppError(401, 'UNAUTHENTICATED', 'Invalid credentials');
    }
    const valid = await argon2_1.default.verify(user.password_hash, input.password);
    if (!valid) {
        await AuditLog_1.AuditLog.create({ user_id: user._id, event: 'LOGIN_FAILED', ip_address: input.ipAddress });
        throw new errors_1.AppError(401, 'UNAUTHENTICATED', 'Invalid credentials');
    }
    const rawRefresh = generateRandomToken();
    const familyId = crypto_1.default.randomUUID();
    const expiresAt = new Date(Date.now() + parseTtlMs(env_1.env.REFRESH_TOKEN_TTL));
    const session = await Session_1.Session.create({
        user_id: user._id,
        family_id: familyId,
        refresh_token_hash: hashToken(rawRefresh),
        client_type: input.clientType,
        device_type: input.deviceType || (input.clientType === 'web' ? 'web' : 'unknown'),
        device_name: input.deviceName || (input.clientType === 'web' ? 'Web Browser' : 'Mobile Device'),
        ip_address: input.ipAddress,
        user_agent: input.userAgent?.slice(0, 300),
        expires_at: expiresAt,
        last_used_at: new Date(),
    });
    const accessToken = signAccessToken(user, session._id.toString(), input.clientType);
    const csrfToken = generateRandomToken();
    await AuditLog_1.AuditLog.create({ user_id: user._id, event: 'LOGIN_SUCCESS', ip_address: input.ipAddress });
    return {
        user: user.toSafeJSON(),
        accessToken,
        refreshToken: rawRefresh,
        csrfToken,
        sessionId: session._id.toString(),
    };
}
async function rotateRefreshToken(rawRefresh) {
    const tokenHash = hashToken(rawRefresh);
    const session = await Session_1.Session.findOne({ refresh_token_hash: tokenHash });
    if (!session) {
        throw new errors_1.AppError(401, 'UNAUTHENTICATED', 'Invalid refresh token');
    }
    // Reuse detection: if already revoked, revoke the entire family
    if (session.revoked_at !== null) {
        await Session_1.Session.updateMany({ family_id: session.family_id, revoked_at: null }, { $set: { revoked_at: new Date() } });
        await AuditLog_1.AuditLog.create({ user_id: session.user_id, event: 'REFRESH_TOKEN_REUSE_DETECTED' });
        throw new errors_1.AppError(401, 'UNAUTHENTICATED', 'Refresh token reuse detected; all sessions in family revoked');
    }
    if (session.expires_at <= new Date()) {
        throw new errors_1.AppError(401, 'TOKEN_EXPIRED', 'Refresh token expired');
    }
    const user = await User_1.User.findById(session.user_id);
    if (!user || user.status !== 'active') {
        throw new errors_1.AppError(401, 'UNAUTHENTICATED', 'User not found or inactive');
    }
    // Revoke old session and issue new one in the same family
    session.revoked_at = new Date();
    await session.save();
    const newRawRefresh = generateRandomToken();
    const newSession = await Session_1.Session.create({
        user_id: user._id,
        family_id: session.family_id,
        refresh_token_hash: hashToken(newRawRefresh),
        client_type: session.client_type,
        device_type: session.device_type,
        device_name: session.device_name,
        ip_address: session.ip_address,
        user_agent: session.user_agent,
        expires_at: new Date(Date.now() + parseTtlMs(env_1.env.REFRESH_TOKEN_TTL)),
        last_used_at: new Date(),
    });
    const accessToken = signAccessToken(user, newSession._id.toString(), session.client_type);
    const csrfToken = generateRandomToken();
    return {
        user: user.toSafeJSON(),
        accessToken,
        refreshToken: newRawRefresh,
        csrfToken,
    };
}
async function logoutSession(sessionId, rawRefresh) {
    if (sessionId && mongoose_1.Types.ObjectId.isValid(sessionId)) {
        await Session_1.Session.updateOne({ _id: sessionId, revoked_at: null }, { $set: { revoked_at: new Date() } });
    }
    else if (rawRefresh) {
        await Session_1.Session.updateOne({ refresh_token_hash: hashToken(rawRefresh), revoked_at: null }, { $set: { revoked_at: new Date() } });
    }
}
async function logoutAllSessions(userId) {
    await Session_1.Session.updateMany({ user_id: userId, revoked_at: null }, { $set: { revoked_at: new Date() } });
    await User_1.User.updateOne({ _id: userId }, { $inc: { token_version: 1 } });
    await AuditLog_1.AuditLog.create({ user_id: userId, event: 'LOGOUT_ALL' });
}
async function requestPasswordReset(email) {
    const user = await User_1.User.findOne({ email: email.toLowerCase(), status: 'active' });
    if (!user)
        return { devToken: undefined };
    const rawToken = generateRandomToken();
    await Token_1.PasswordResetToken.create({
        user_id: user._id,
        token_hash: hashToken(rawToken),
        expires_at: new Date(Date.now() + 60 * 60 * 1000),
    });
    await emailService_1.emailService.send({
        to: user.email,
        subject: 'Reset your MyPocket 2.0 password',
        text: `Your password reset token is: ${rawToken}`,
    }, { token: rawToken, type: 'password_reset' });
    await AuditLog_1.AuditLog.create({ user_id: user._id, event: 'PASSWORD_RESET_REQUESTED' });
    return { devToken: env_1.env.NODE_ENV === 'test' ? rawToken : undefined };
}
async function resetPassword(rawToken, newPassword) {
    const tokenDoc = await Token_1.PasswordResetToken.findOne({
        token_hash: hashToken(rawToken),
        used_at: null,
        expires_at: { $gt: new Date() },
    });
    if (!tokenDoc) {
        throw new errors_1.AppError(400, 'BAD_REQUEST', 'Invalid or expired reset token');
    }
    const user = await User_1.User.findById(tokenDoc.user_id);
    if (!user || user.status !== 'active') {
        throw new errors_1.AppError(404, 'NOT_FOUND', 'User not found');
    }
    tokenDoc.used_at = new Date();
    await tokenDoc.save();
    user.password_hash = await argon2_1.default.hash(newPassword, { type: argon2_1.default.argon2id });
    user.token_version += 1;
    await user.save();
    await Session_1.Session.updateMany({ user_id: user._id, revoked_at: null }, { $set: { revoked_at: new Date() } });
    await AuditLog_1.AuditLog.create({ user_id: user._id, event: 'PASSWORD_RESET_COMPLETED' });
}
//# sourceMappingURL=authService.js.map