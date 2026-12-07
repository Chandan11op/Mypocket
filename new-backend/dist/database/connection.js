"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDatabase = connectDatabase;
exports.disconnectDatabase = disconnectDatabase;
exports.pingDatabase = pingDatabase;
exports.getLastSuccessfulPing = getLastSuccessfulPing;
const mongoose_1 = __importDefault(require("mongoose"));
const logger_1 = require("../utils/logger");
let lastSuccessfulPing = null;
async function connectDatabase(uri) {
    mongoose_1.default.set('strictQuery', true);
    await mongoose_1.default.connect(uri);
    lastSuccessfulPing = new Date();
    logger_1.logger.info('Connected to MongoDB');
}
async function disconnectDatabase() {
    await mongoose_1.default.disconnect();
    logger_1.logger.info('Disconnected from MongoDB');
}
async function pingDatabase() {
    if (mongoose_1.default.connection.readyState !== 1 || !mongoose_1.default.connection.db) {
        return false;
    }
    try {
        await mongoose_1.default.connection.db.admin().ping();
        lastSuccessfulPing = new Date();
        return true;
    }
    catch {
        return false;
    }
}
function getLastSuccessfulPing() {
    return lastSuccessfulPing;
}
//# sourceMappingURL=connection.js.map