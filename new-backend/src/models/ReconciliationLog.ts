import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IReconciliationLog extends Document {
  user_id: Types.ObjectId;
  account_id: Types.ObjectId;
  statement_date: Date;
  statement_balance_paise: number;
  ledger_balance_paise: number;
  difference_paise: number;
  status: 'MATCHED' | 'DISCREPANCY';
  notes?: string;
  created_at: Date;
}

const reconciliationLogSchema = new Schema<IReconciliationLog>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    account_id: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    statement_date: { type: Date, required: true },
    statement_balance_paise: { type: Number, required: true },
    ledger_balance_paise: { type: Number, required: true },
    difference_paise: { type: Number, required: true },
    status: { type: String, enum: ['MATCHED', 'DISCREPANCY'], required: true },
    notes: { type: String, maxlength: 500 },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
  }
);

reconciliationLogSchema.index({ user_id: 1, account_id: 1, created_at: -1 });

export const ReconciliationLog = mongoose.model<IReconciliationLog>('ReconciliationLog', reconciliationLogSchema, 'reconciliation_logs');
