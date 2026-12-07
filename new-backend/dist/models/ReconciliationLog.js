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
exports.ReconciliationLog = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const reconciliationLogSchema = new mongoose_1.Schema({
    user_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true },
    account_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Account', required: true },
    statement_date: { type: Date, required: true },
    statement_balance_paise: { type: Number, required: true },
    ledger_balance_paise: { type: Number, required: true },
    difference_paise: { type: Number, required: true },
    status: { type: String, enum: ['MATCHED', 'DISCREPANCY'], required: true },
    notes: { type: String, maxlength: 500 },
}, {
    timestamps: { createdAt: 'created_at', updatedAt: false },
});
reconciliationLogSchema.index({ user_id: 1, account_id: 1, created_at: -1 });
exports.ReconciliationLog = mongoose_1.default.model('ReconciliationLog', reconciliationLogSchema, 'reconciliation_logs');
//# sourceMappingURL=ReconciliationLog.js.map