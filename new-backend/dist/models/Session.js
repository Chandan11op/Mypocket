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
exports.Session = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const sessionSchema = new mongoose_1.Schema({
    user_id: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});
sessionSchema.index({ user_id: 1, revoked_at: 1 });
sessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
exports.Session = mongoose_1.default.model('Session', sessionSchema);
//# sourceMappingURL=Session.js.map