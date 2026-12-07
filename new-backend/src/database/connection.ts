import mongoose from 'mongoose';
import { logger } from '../utils/logger';

let lastSuccessfulPing: Date | null = null;

export async function connectDatabase(uri: string): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  lastSuccessfulPing = new Date();
  logger.info('Connected to MongoDB');
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  logger.info('Disconnected from MongoDB');
}

export async function pingDatabase(): Promise<boolean> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }
  try {
    await mongoose.connection.db.admin().ping();
    lastSuccessfulPing = new Date();
    return true;
  } catch {
    return false;
  }
}

export function getLastSuccessfulPing(): Date | null {
  return lastSuccessfulPing;
}
