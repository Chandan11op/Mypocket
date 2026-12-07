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
exports.User = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const userSchema = new mongoose_1.Schema({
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
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});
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
exports.User = mongoose_1.default.model('User', userSchema);
//# sourceMappingURL=User.js.map