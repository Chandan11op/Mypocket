import mongoose, { Schema, Document, Types } from 'mongoose';

export type TransactionType =
  | 'INCOME'
  | 'EXPENSE'
  | 'TRANSFER'
  | 'INVESTMENT'
  | 'BORROW'
  | 'REPAYMENT'
  | 'LEND'
  | 'RECEIVABLE_PAYMENT'
  | 'OPENING_BALANCE'
  | 'ADJUSTMENT'
  | 'REVERSAL';

export interface IJournalLine {
  account_id: Types.ObjectId;
  debit_paise: number;
  credit_paise: number;
  memo?: string;
}

export interface IJournalEntry extends Document {
  user_id: Types.ObjectId;
  date: Date;
  transaction_type: TransactionType;
  status: 'POSTED' | 'REVERSED';
  description: string;
  notes?: string;
  person_id?: Types.ObjectId;
  person_name?: string;
  lines: IJournalLine[];
  reverses_entry_id?: Types.ObjectId;
  reversed_by_entry_id?: Types.ObjectId;
  replaces_entry_id?: Types.ObjectId;
  idempotency_key?: string;
  request_hash?: string;
  created_at: Date;
  updated_at: Date;
}

const journalLineSchema = new Schema<IJournalLine>(
  {
    account_id: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    debit_paise: { type: Number, required: true, min: 0, validate: { validator: Number.isInteger, message: 'debit_paise must be an integer' } },
    credit_paise: { type: Number, required: true, min: 0, validate: { validator: Number.isInteger, message: 'credit_paise must be an integer' } },
    memo: { type: String, trim: true, maxlength: 250 },
  },
  { _id: false }
);

const journalEntrySchema = new Schema<IJournalEntry>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true },
    transaction_type: {
      type: String,
      enum: ['INCOME', 'EXPENSE', 'TRANSFER', 'INVESTMENT', 'BORROW', 'REPAYMENT', 'LEND', 'RECEIVABLE_PAYMENT', 'OPENING_BALANCE', 'ADJUSTMENT', 'REVERSAL'],
      required: true,
    },
    status: { type: String, enum: ['POSTED', 'REVERSED'], default: 'POSTED' },
    description: { type: String, required: true, trim: true, maxlength: 250 },
    notes: { type: String, trim: true, maxlength: 2000 },
    person_id: { type: Schema.Types.ObjectId, ref: 'Person' },
    person_name: { type: String, trim: true, maxlength: 100 },
    lines: {
      type: [journalLineSchema],
      required: true,
      validate: [
        {
          validator: (lines: IJournalLine[]) => Array.isArray(lines) && lines.length >= 2,
          message: 'A journal entry must have at least 2 lines',
        },
        {
          validator: (lines: IJournalLine[]) =>
            lines.every((l) => (l.debit_paise > 0 && l.credit_paise === 0) || (l.credit_paise > 0 && l.debit_paise === 0)),
          message: 'Each journal line must have either debit_paise > 0 or credit_paise > 0, never both or neither',
        },
        {
          validator: (lines: IJournalLine[]) => {
            const totalDebits = lines.reduce((sum, l) => sum + l.debit_paise, 0);
            const totalCredits = lines.reduce((sum, l) => sum + l.credit_paise, 0);
            return totalDebits === totalCredits && totalDebits > 0;
          },
          message: 'Total debits must equal total credits and be greater than zero',
        },
      ],
    },
    reverses_entry_id: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    reversed_by_entry_id: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    replaces_entry_id: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    idempotency_key: { type: String, maxlength: 128 },
    request_hash: { type: String, maxlength: 64 },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

journalEntrySchema.index({ user_id: 1, date: 1, created_at: 1, _id: 1 });
journalEntrySchema.index({ user_id: 1, status: 1, transaction_type: 1, date: -1 });
journalEntrySchema.index({ user_id: 1, person_id: 1, date: -1 });
journalEntrySchema.index({ user_id: 1, 'lines.account_id': 1, date: 1 });
journalEntrySchema.index({ user_id: 1, idempotency_key: 1 }, { unique: true, partialFilterExpression: { idempotency_key: { $type: 'string' } } });

export const JournalEntry = mongoose.model<IJournalEntry>('JournalEntry', journalEntrySchema, 'journal_entries');
