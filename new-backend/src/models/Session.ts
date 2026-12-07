import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISession extends Document {
  user_id: Types.ObjectId;
  family_id: string;
  refresh_token_hash: string;
  client_type: 'web' | 'device';
  device_type: 'web' | 'android' | 'ios' | 'unknown';
  device_name: string;
  ip_address?: string;
  user_agent?: string;
  expires_at: Date;
  revoked_at: Date | null;
  last_used_at: Date;
  created_at: Date;
  updated_at: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    family_id: { type: String, required: true, index: true },
    refresh_token_hash: { type: String, required: true, unique: true },
    client_type: { type: String, enum: ['web', 'device'], required: true },
    device_type: { type: String, enum: ['web', 'android', 'ios', 'unknown'], default: 'unknown' },
    device_name: { type: String, maxlength: 100, default: 'Unknown Device' },
    ip_address: { type: String, maxlength: 100 },
    user_agent: { type: String, maxlength: 300 },
    expires_at: { type: Date, required: true },
    revoked_at: { type: Date, default: null },
    last_used_at: { type: Date, default: () => new Date() },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

sessionSchema.index({ user_id: 1, revoked_at: 1 });
sessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export const Session = mongoose.model<ISession>('Session', sessionSchema);
