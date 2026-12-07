import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPerson extends Document {
  user_id: Types.ObjectId;
  name: string;
  normalized_name: string;
  phone?: string;
  email?: string;
  notes?: string;
  is_archived: boolean;
  created_at: Date;
  updated_at: Date;
}

const personSchema = new Schema<IPerson>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    normalized_name: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true, maxlength: 120 },
    notes: { type: String, trim: true, maxlength: 500 },
    is_archived: { type: Boolean, default: false },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

personSchema.index({ user_id: 1, normalized_name: 1 }, { unique: true });
personSchema.index({ user_id: 1, is_archived: 1 });

export const Person = mongoose.model<IPerson>('Person', personSchema);
