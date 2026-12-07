import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IUserSettings extends Document {
  user_id: Types.ObjectId;
  theme: 'light' | 'dark' | 'system';
  currency: 'INR';
  date_format: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  theme_color: string;
  compact_mode: boolean;
  notify_security: boolean;
  created_at: Date;
  updated_at: Date;
}

const userSettingsSchema = new Schema<IUserSettings>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
    currency: { type: String, enum: ['INR'], default: 'INR' },
    date_format: { type: String, enum: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'], default: 'DD/MM/YYYY' },
    theme_color: { type: String, default: '#0f766e' },
    compact_mode: { type: Boolean, default: false },
    notify_security: { type: Boolean, default: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

export const UserSettings = mongoose.model<IUserSettings>('UserSettings', userSettingsSchema, 'user_settings');
