import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IChatMessage extends Document {
  user_id: Types.ObjectId;
  role: 'user' | 'assistant';
  content: string;
  created_at: Date;
}

const chatHistorySchema = new Schema<IChatMessage>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true, maxlength: 10000 },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
  }
);

chatHistorySchema.index({ user_id: 1, created_at: -1 });

export const ChatHistory = mongoose.model<IChatMessage>('ChatHistory', chatHistorySchema, 'chat_history');
