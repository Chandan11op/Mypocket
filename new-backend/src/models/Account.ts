import mongoose, { Schema, Document, Types } from 'mongoose';

export type AccountClass = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
export type AccountType =
  | 'CASH'
  | 'BANK'
  | 'WALLET'
  | 'RECEIVABLE'
  | 'INVESTMENT'
  | 'CREDIT_CARD'
  | 'LOAN'
  | 'PAYABLE'
  | 'EQUITY'
  | 'INCOME'
  | 'EXPENSE';

export interface IAccount extends Document {
  user_id: Types.ObjectId;
  name: string;
  account_class: AccountClass;
  account_type: AccountType;
  institution_name?: string;
  description?: string;
  currency: string;
  is_active: boolean;
  is_system: boolean;
  opening_balance_paise: number;
  opening_balance_date?: Date;
  last_reconciled_at?: Date;
  last_reconciled_balance_paise?: number;
  created_at: Date;
  updated_at: Date;
}

const accountSchema = new Schema<IAccount>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    account_class: { type: String, enum: ['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'], required: true },
    account_type: {
      type: String,
      enum: ['CASH', 'BANK', 'WALLET', 'RECEIVABLE', 'INVESTMENT', 'CREDIT_CARD', 'LOAN', 'PAYABLE', 'EQUITY', 'INCOME', 'EXPENSE'],
      required: true,
    },
    institution_name: { type: String, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500 },
    currency: { type: String, default: 'INR' },
    is_active: { type: Boolean, default: true },
    is_system: { type: Boolean, default: false },
    opening_balance_paise: { type: Number, default: 0 },
    opening_balance_date: { type: Date },
    last_reconciled_at: { type: Date },
    last_reconciled_balance_paise: { type: Number },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

accountSchema.index({ user_id: 1, name: 1 }, { unique: true });
accountSchema.index({ user_id: 1, account_class: 1 });
accountSchema.index({ user_id: 1, is_active: 1 });

export const Account = mongoose.model<IAccount>('Account', accountSchema);
