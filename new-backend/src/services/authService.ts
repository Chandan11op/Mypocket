import crypto from 'crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { User, IUser } from '../models/User';
import { Session } from '../models/Session';
import { EmailVerificationToken, PasswordResetToken } from '../models/Token';
import { Account, AccountClass, AccountType } from '../models/Account';
import { UserSettings } from '../models/UserSettings';
import { AuditLog } from '../models/AuditLog';
import { AppError } from '../utils/errors';
import { emailService } from './emailService';

const DEFAULT_ACCOUNTS: Array<{ name: string; account_class: AccountClass; account_type: AccountType; is_system: boolean }> = [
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

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function generateRandomToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function signAccessToken(user: IUser, sessionId: string, clientType: 'web' | 'device'): string {
  return jwt.sign(
    {
      sub: user._id.toString(),
      sid: sessionId,
      tv: user.token_version,
      client: clientType,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'] }
  );
}

function parseTtlMs(ttl: string): number {
  const match = ttl.match(/^(\d+)([smhd])$/);
  if (!match) return 30 * 24 * 60 * 60 * 1000;
  const val = parseInt(match[1], 10);
  const unit = match[2];
  const mult = unit === 's' ? 1000 : unit === 'm' ? 60000 : unit === 'h' ? 3600000 : 86400000;
  return val * mult;
}

export async function registerUser(input: {
  mobile_number: string;
  username: string;
  email: string;
  full_name: string;
  date_of_birth: string;
  password: string;
}) {
  const normalizedMobile = input.mobile_number.replace(/\D/g, '');
  const existing = await User.findOne({
    $or: [
      { mobile_number: normalizedMobile },
      { username: input.username.toLowerCase() },
      { email: input.email.toLowerCase() },
    ],
  });
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'User with this mobile number, username, or email already exists');
  }

  const password_hash = await argon2.hash(input.password, { type: argon2.argon2id });
  const user = await User.create({
    mobile_number: normalizedMobile,
    username: input.username.toLowerCase(),
    email: input.email.toLowerCase(),
    full_name: input.full_name,
    date_of_birth: new Date(input.date_of_birth),
    password_hash,
    email_verified_at: null,
  });

  await Account.insertMany(
    DEFAULT_ACCOUNTS.map((acc) => ({
      user_id: user._id,
      ...acc,
      currency: 'INR',
      is_active: true,
    }))
  );

  await UserSettings.create({ user_id: user._id });

  const rawToken = generateRandomToken();
  await EmailVerificationToken.create({
    user_id: user._id,
    token_hash: hashToken(rawToken),
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  await emailService.send(
    {
      to: user.email,
      subject: 'Verify your MyPocket 2.0 email',
      text: `Your verification token is: ${rawToken}`,
    },
    { token: rawToken, type: 'email_verification' }
  );

  await AuditLog.create({ user_id: user._id, event: 'USER_REGISTERED' });

  return { user: user.toSafeJSON(), verificationToken: env.NODE_ENV === 'test' ? rawToken : undefined };
}

export async function verifyEmail(rawToken: string) {
  const tokenDoc = await EmailVerificationToken.findOne({
    token_hash: hashToken(rawToken),
    used_at: null,
    expires_at: { $gt: new Date() },
  });
  if (!tokenDoc) {
    throw new AppError(400, 'BAD_REQUEST', 'Invalid or expired verification token');
  }

  const user = await User.findById(tokenDoc.user_id);
  if (!user || user.status !== 'active') {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  tokenDoc.used_at = new Date();
  await tokenDoc.save();

  if (user.pending_email) {
    user.email = user.pending_email;
    user.pending_email = null;
  }
  user.email_verified_at = new Date();
  await user.save();

  await AuditLog.create({ user_id: user._id, event: 'EMAIL_VERIFIED' });
  return user.toSafeJSON();
}

export async function loginUser(input: {
  identifier: string;
  password: string;
  clientType: 'web' | 'device';
  deviceType?: 'web' | 'android' | 'ios' | 'unknown';
  deviceName?: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const id = input.identifier.trim().toLowerCase();
  const digits = input.identifier.replace(/\D/g, '');
  const user = await User.findOne({
    status: 'active',
    $or: [{ email: id }, { username: id }, ...(digits ? [{ mobile_number: digits }] : [])],
  }).select('+password_hash');

  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid credentials');
  }

  const valid = await argon2.verify(user.password_hash, input.password);
  if (!valid) {
    await AuditLog.create({ user_id: user._id, event: 'LOGIN_FAILED', ip_address: input.ipAddress });
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid credentials');
  }

  const rawRefresh = generateRandomToken();
  const familyId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + parseTtlMs(env.REFRESH_TOKEN_TTL));

  const session = await Session.create({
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

  await AuditLog.create({ user_id: user._id, event: 'LOGIN_SUCCESS', ip_address: input.ipAddress });

  return {
    user: user.toSafeJSON(),
    accessToken,
    refreshToken: rawRefresh,
    csrfToken,
    sessionId: session._id.toString(),
  };
}

export async function rotateRefreshToken(rawRefresh: string) {
  const tokenHash = hashToken(rawRefresh);
  const session = await Session.findOne({ refresh_token_hash: tokenHash });

  if (!session) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid refresh token');
  }

  // Reuse detection: if already revoked, revoke the entire family
  if (session.revoked_at !== null) {
    await Session.updateMany({ family_id: session.family_id, revoked_at: null }, { $set: { revoked_at: new Date() } });
    await AuditLog.create({ user_id: session.user_id, event: 'REFRESH_TOKEN_REUSE_DETECTED' });
    throw new AppError(401, 'UNAUTHENTICATED', 'Refresh token reuse detected; all sessions in family revoked');
  }

  if (session.expires_at <= new Date()) {
    throw new AppError(401, 'TOKEN_EXPIRED', 'Refresh token expired');
  }

  const user = await User.findById(session.user_id);
  if (!user || user.status !== 'active') {
    throw new AppError(401, 'UNAUTHENTICATED', 'User not found or inactive');
  }

  // Revoke old session and issue new one in the same family
  session.revoked_at = new Date();
  await session.save();

  const newRawRefresh = generateRandomToken();
  const newSession = await Session.create({
    user_id: user._id,
    family_id: session.family_id,
    refresh_token_hash: hashToken(newRawRefresh),
    client_type: session.client_type,
    device_type: session.device_type,
    device_name: session.device_name,
    ip_address: session.ip_address,
    user_agent: session.user_agent,
    expires_at: new Date(Date.now() + parseTtlMs(env.REFRESH_TOKEN_TTL)),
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

export async function logoutSession(sessionId?: string, rawRefresh?: string) {
  if (sessionId && Types.ObjectId.isValid(sessionId)) {
    await Session.updateOne({ _id: sessionId, revoked_at: null }, { $set: { revoked_at: new Date() } });
  } else if (rawRefresh) {
    await Session.updateOne({ refresh_token_hash: hashToken(rawRefresh), revoked_at: null }, { $set: { revoked_at: new Date() } });
  }
}

export async function logoutAllSessions(userId: Types.ObjectId) {
  await Session.updateMany({ user_id: userId, revoked_at: null }, { $set: { revoked_at: new Date() } });
  await User.updateOne({ _id: userId }, { $inc: { token_version: 1 } });
  await AuditLog.create({ user_id: userId, event: 'LOGOUT_ALL' });
}

export async function requestPasswordReset(email: string) {
  const user = await User.findOne({ email: email.toLowerCase(), status: 'active' });
  if (!user) return { devToken: undefined };

  const rawToken = generateRandomToken();
  await PasswordResetToken.create({
    user_id: user._id,
    token_hash: hashToken(rawToken),
    expires_at: new Date(Date.now() + 60 * 60 * 1000),
  });

  await emailService.send(
    {
      to: user.email,
      subject: 'Reset your MyPocket 2.0 password',
      text: `Your password reset token is: ${rawToken}`,
    },
    { token: rawToken, type: 'password_reset' }
  );

  await AuditLog.create({ user_id: user._id, event: 'PASSWORD_RESET_REQUESTED' });
  return { devToken: env.NODE_ENV === 'test' ? rawToken : undefined };
}

export async function resetPassword(rawToken: string, newPassword: string) {
  const tokenDoc = await PasswordResetToken.findOne({
    token_hash: hashToken(rawToken),
    used_at: null,
    expires_at: { $gt: new Date() },
  });
  if (!tokenDoc) {
    throw new AppError(400, 'BAD_REQUEST', 'Invalid or expired reset token');
  }

  const user = await User.findById(tokenDoc.user_id);
  if (!user || user.status !== 'active') {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  tokenDoc.used_at = new Date();
  await tokenDoc.save();

  user.password_hash = await argon2.hash(newPassword, { type: argon2.argon2id });
  user.token_version += 1;
  await user.save();

  await Session.updateMany({ user_id: user._id, revoked_at: null }, { $set: { revoked_at: new Date() } });
  await AuditLog.create({ user_id: user._id, event: 'PASSWORD_RESET_COMPLETED' });
}
