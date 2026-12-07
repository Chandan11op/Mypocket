import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAuditLog extends Document {
  user_id?: Types.ObjectId;
  event: string;
  ip_address?: string;
  user_agent?: string;
  metadata?: Record<string, unknown>;
  created_at: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    event: { type: String, required: true, index: true },
    ip_address: { type: String, maxlength: 100 },
    user_agent: { type: String, maxlength: 300 },
    metadata: { type: Schema.Types.Mixed },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
  }
);

auditLogSchema.index({ user_id: 1, created_at: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema, 'audit_logs');
