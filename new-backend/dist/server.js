"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const env_1 = require("./config/env");
const connection_1 = require("./database/connection");
const app_1 = require("./app");
const logger_1 = require("./utils/logger");
async function start() {
    await (0, connection_1.connectDatabase)(env_1.env.MONGODB_URI);
    const app = (0, app_1.createApp)();
    const server = app.listen(env_1.env.PORT, () => {
        logger_1.logger.info({ port: env_1.env.PORT, env: env_1.env.NODE_ENV }, 'MyPocket 2.0 Backend listening');
    });
    const shutdown = async (signal) => {
        logger_1.logger.info({ signal }, 'Shutting down gracefully');
        server.close(async () => {
            await (0, connection_1.disconnectDatabase)();
            process.exit(0);
        });
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}
start().catch((err) => {
    logger_1.logger.fatal({ err }, 'Failed to start server');
    process.exit(1);
});
//# sourceMappingURL=server.js.map