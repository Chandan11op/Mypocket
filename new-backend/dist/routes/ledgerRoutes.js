"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reportsRouter = exports.ledgerRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const accountingService_1 = require("../services/accountingService");
const exportService_1 = require("../services/exportService");
const response_1 = require("../utils/response");
exports.ledgerRouter = (0, express_1.Router)();
exports.reportsRouter = (0, express_1.Router)();
exports.ledgerRouter.use(auth_1.authenticate);
exports.reportsRouter.use(auth_1.authenticate);
exports.ledgerRouter.get('/summary', async (req, res) => {
    const from = req.query.from ? new Date(req.query.from) : undefined;
    const to = req.query.to ? new Date(req.query.to) : undefined;
    const summary = await (0, accountingService_1.getDashboardSummary)(req.user._id, from, to);
    return (0, response_1.sendSuccess)(res, summary, 'Dashboard summary retrieved');
});
exports.ledgerRouter.get('/statement', async (req, res) => {
    const from = req.query.from ? new Date(req.query.from) : undefined;
    const to = req.query.to ? new Date(req.query.to) : undefined;
    const accountId = req.query.account_id;
    const statement = await (0, accountingService_1.getLedgerStatement)(req.user._id, { from, to, accountId });
    return (0, response_1.sendSuccess)(res, statement, 'Ledger statement retrieved');
});
exports.reportsRouter.get('/income-statement', async (req, res) => {
    const from = req.query.from ? new Date(req.query.from) : undefined;
    const to = req.query.to ? new Date(req.query.to) : undefined;
    const summary = await (0, accountingService_1.getDashboardSummary)(req.user._id, from, to);
    return (0, response_1.sendSuccess)(res, {
        total_income: summary.total_income,
        total_expenses: summary.total_expenses,
        net_surplus: summary.net_cash_flow,
        expense_breakdown: summary.top_categories,
        monthly_series: summary.monthly_series,
    }, 'Income statement generated');
});
exports.reportsRouter.get('/balance-sheet', async (req, res) => {
    const summary = await (0, accountingService_1.getDashboardSummary)(req.user._id);
    return (0, response_1.sendSuccess)(res, {
        total_assets: summary.total_assets,
        total_liabilities: summary.total_liabilities,
        net_worth: summary.net_worth,
    }, 'Balance sheet generated');
});
exports.reportsRouter.get('/export/excel', async (req, res) => {
    const from = req.query.from ? new Date(req.query.from) : undefined;
    const to = req.query.to ? new Date(req.query.to) : undefined;
    const buffer = await (0, exportService_1.generateLedgerWorkbook)(req.user._id, { from, to });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="mypocket-ledger.xlsx"');
    return res.send(buffer);
});
//# sourceMappingURL=ledgerRoutes.js.map