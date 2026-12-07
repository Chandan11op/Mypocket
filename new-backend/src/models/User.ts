import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  mobile_number: string;
  username: string;
  email: string;
  email_verified_at: Date | null;
  pending_email?: string | null;
  full_name: string;
  date_of_birth: Date;
  password_hash: string;
  profile_photo_url?: string | null;
  timezone: string;
  token_version: number;
  status: 'active' | 'deleted';
  created_at: Date;
  updated_at: Date;
  toSafeJSON(): Record<string, unknown>;
}

const userSchema = new Schema<IUser>(
  {
    mobile_number: { type: String, required: true, unique: true, trim: true },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 30 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email_verified_at: { type: Date, default: null },
    pending_email: { type: String, lowercase: true, trim: true, default: null },
    full_name: { type: String, required: true, trim: true, maxlength: 100 },
    date_of_birth: { type: Date, required: true },
    password_hash: { type: String, required: true, select: false },
    profile_photo_url: { type: String, maxlength: 500, default: null },
    timezone: { type: String, default: 'Asia/Kolkata' },
    token_version: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'deleted'], default: 'active' },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    mobile_number: this.mobile_number,
    username: this.username,
    email: this.email,
    email_verified: this.email_verified_at !== null,
    full_name: this.full_name,
    date_of_birth: this.date_of_birth,
    profile_photo_url: this.profile_photo_url ?? null,
    timezone: this.timezone,
    created_at: this.created_at,
  };
};

export const User = mongoose.model<IUser>('User', userSchema);
