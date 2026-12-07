"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.JournalEntry = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const journalLineSchema = new mongoose_1.Schema({
    account_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Account', required: true },
    debit_paise: { type: Number, required: true, min: 0, validate: { validator: Number.isInteger, message: 'debit_paise must be an integer' } },
    credit_paise: { type: Number, required: true, min: 0, validate: { validator: Number.isInteger, message: 'credit_paise must be an integer' } },
    memo: { type: String, trim: true, maxlength: 250 },
}, { _id: false });
const journalEntrySchema = new mongoose_1.Schema({
    user_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true },
    transaction_type: {
        type: String,
        enum: ['INCOME', 'EXPENSE', 'TRANSFER', 'INVESTMENT', 'BORROW', 'REPAYMENT', 'LEND', 'RECEIVABLE_PAYMENT', 'OPENING_BALANCE', 'ADJUSTMENT', 'REVERSAL'],
        required: true,
    },
    status: { type: String, enum: ['POSTED', 'REVERSED'], default: 'POSTED' },
    description: { type: String, required: true, trim: true, maxlength: 250 },
    notes: { type: String, trim: true, maxlength: 2000 },
    person_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Person' },
    person_name: { type: String, trim: true, maxlength: 100 },
    lines: {
        type: [journalLineSchema],
        required: true,
        validate: [
            {
                validator: (lines) => Array.isArray(lines) && lines.length >= 2,
                message: 'A journal entry must have at least 2 lines',
            },
            {
                validator: (lines) => lines.every((l) => (l.debit_paise > 0 && l.credit_paise === 0) || (l.credit_paise > 0 && l.debit_paise === 0)),
                message: 'Each journal line must have either debit_paise > 0 or credit_paise > 0, never both or neither',
            },
            {
                validator: (lines) => {
                    const totalDebits = lines.reduce((sum, l) => sum + l.debit_paise, 0);
                    const totalCredits = lines.reduce((sum, l) => sum + l.credit_paise, 0);
                    return totalDebits === totalCredits && totalDebits > 0;
                },
                message: 'Total debits must equal total credits and be greater than zero',
            },
        ],
    },
    reverses_entry_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'JournalEntry' },
    reversed_by_entry_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'JournalEntry' },
    replaces_entry_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'JournalEntry' },
    idempotency_key: { type: String, maxlength: 128 },
    request_hash: { type: String, maxlength: 64 },
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});
journalEntrySchema.index({ user_id: 1, date: 1, created_at: 1, _id: 1 });
journalEntrySchema.index({ user_id: 1, status: 1, transaction_type: 1, date: -1 });
journalEntrySchema.index({ user_id: 1, person_id: 1, date: -1 });
journalEntrySchema.index({ user_id: 1, 'lines.account_id': 1, date: 1 });
journalEntrySchema.index({ user_id: 1, idempotency_key: 1 }, { unique: true, partialFilterExpression: { idempotency_key: { $type: 'string' } } });
exports.JournalEntry = mongoose_1.default.model('JournalEntry', journalEntrySchema, 'journal_entries');
//# sourceMappingURL=JournalEntry.js.map