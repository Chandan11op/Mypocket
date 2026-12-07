"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notFoundHandler = notFoundHandler;
exports.errorHandler = errorHandler;
const zod_1 = require("zod");
const errors_1 = require("../utils/errors");
const logger_1 = require("../utils/logger");
function notFoundHandler(req, res) {
    return res.status(404).json({
        success: false,
        message: `Route ${req.method} ${req.originalUrl} not found`,
        code: 'NOT_FOUND',
        data: null,
        meta: null,
    });
}
function errorHandler(err, req, res, _next) {
    if (err instanceof errors_1.AppError) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message,
            code: err.code,
            errors: err.errors,
            data: null,
            meta: null,
        });
    }
    if (err instanceof zod_1.ZodError) {
        return res.status(422).json({
            success: false,
            message: 'Validation failed',
            code: 'VALIDATION_ERROR',
            errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
            data: null,
            meta: null,
        });
    }
    // Mongoose duplicate key error
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === 11000) {
        return res.status(409).json({
            success: false,
            message: 'Resource already exists',
            code: 'CONFLICT',
            data: null,
            meta: null,
        });
    }
    // Malformed JSON
    if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
        return res.status(400).json({
            success: false,
            message: 'Malformed JSON body',
            code: 'BAD_REQUEST',
            data: null,
            meta: null,
        });
    }
    logger_1.logger.error({ err, path: req.originalUrl, method: req.method }, 'Unhandled error');
    return res.status(500).json({
        success: false,
        message: 'Internal server error',
        code: 'INTERNAL',
        data: null,
        meta: null,
    });
}
//# sourceMappingURL=errorHandler.js.map