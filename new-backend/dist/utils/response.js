"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendSuccess = sendSuccess;
function sendSuccess(res, data, message = 'OK', statusCode = 200, meta = null) {
    return res.status(statusCode).json({
        success: true,
        message,
        data,
        meta,
    });
}
//# sourceMappingURL=response.js.map