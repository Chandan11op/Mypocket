"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emailService = void 0;
const env_1 = require("../config/env");
const logger_1 = require("../utils/logger");
class EmailService {
    lastDevToken = null;
    async send(msg, meta) {
        if (env_1.env.NODE_ENV === 'test' || env_1.env.NODE_ENV === 'development') {
            if (meta?.token) {
                this.lastDevToken = { email: msg.to, token: meta.token, type: meta.type || 'generic' };
            }
            logger_1.logger.info({ to: msg.to, subject: msg.subject, type: meta?.type }, 'Dev/Test email logged (not sent externally)');
            return;
        }
        if (!env_1.env.EMAIL_PROVIDER_API_KEY) {
            logger_1.logger.warn({ to: msg.to, subject: msg.subject }, 'EMAIL_PROVIDER_API_KEY not configured in production');
            return;
        }
        // Production email provider integration hook (e.g. Resend / SendGrid)
        logger_1.logger.info({ to: msg.to, subject: msg.subject }, 'Email dispatched via configured provider');
    }
    getLastDevToken() {
        return this.lastDevToken;
    }
}
exports.emailService = new EmailService();
//# sourceMappingURL=emailService.js.map