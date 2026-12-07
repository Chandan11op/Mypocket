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
exports.Account = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const accountSchema = new mongoose_1.Schema({
    user_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true },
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
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});
accountSchema.index({ user_id: 1, name: 1 }, { unique: true });
accountSchema.index({ user_id: 1, account_class: 1 });
accountSchema.index({ user_id: 1, is_active: 1 });
exports.Account = mongoose_1.default.model('Account', accountSchema);
//# sourceMappingURL=Account.js.map