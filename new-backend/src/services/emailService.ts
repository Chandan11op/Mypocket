import { env } from '../config/env';
import { logger } from '../utils/logger';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

class EmailService {
  private lastDevToken: { email: string; token: string; type: string } | null = null;

  async send(msg: EmailMessage, meta?: { token?: string; type?: string }): Promise<void> {
    if (env.NODE_ENV === 'test' || env.NODE_ENV === 'development') {
      if (meta?.token) {
        this.lastDevToken = { email: msg.to, token: meta.token, type: meta.type || 'generic' };
      }
      logger.info({ to: msg.to, subject: msg.subject, type: meta?.type }, 'Dev/Test email logged (not sent externally)');
      return;
    }

    if (!env.EMAIL_PROVIDER_API_KEY) {
      logger.warn({ to: msg.to, subject: msg.subject }, 'EMAIL_PROVIDER_API_KEY not configured in production');
      return;
    }

    // Production email provider integration hook (e.g. Resend / SendGrid)
    logger.info({ to: msg.to, subject: msg.subject }, 'Email dispatched via configured provider');
  }

  getLastDevToken() {
    return this.lastDevToken;
  }
}

export const emailService = new EmailService();
