import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IToken extends Document {
  user_id: Types.ObjectId;
  token_hash: string;
  used_at: Date | null;
  expires_at: Date;
  created_at: Date;
}

const tokenSchema = new Schema<IToken>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    token_hash: { type: String, required: true, unique: true },
    used_at: { type: Date, default: null },
    expires_at: { type: Date, required: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
  }
);

tokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export const EmailVerificationToken = mongoose.model<IToken>('EmailVerificationToken', tokenSchema, 'email_verification_tokens');
export const PasswordResetToken = mongoose.model<IToken>('PasswordResetToken', tokenSchema, 'password_reset_tokens');
