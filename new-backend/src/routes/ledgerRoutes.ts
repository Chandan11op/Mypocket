import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticate } from '../middleware/auth';
import { getDashboardSummary, getLedgerStatement } from '../services/accountingService';
import { generateLedgerWorkbook } from '../services/exportService';
import { sendSuccess } from '../utils/response';

export const ledgerRouter = Router();
export const reportsRouter = Router();

ledgerRouter.use(authenticate);
reportsRouter.use(authenticate);

ledgerRouter.get('/summary', async (req: Request, res: Response) => {
  const from = req.query.from ? new Date(req.query.from as string) : undefined;
  const to = req.query.to ? new Date(req.query.to as string) : undefined;
  const summary = await getDashboardSummary(req.user!._id as Types.ObjectId, from, to);
  return sendSuccess(res, summary, 'Dashboard summary retrieved');
});

ledgerRouter.get('/statement', async (req: Request, res: Response) => {
  const from = req.query.from ? new Date(req.query.from as string) : undefined;
  const to = req.query.to ? new Date(req.query.to as string) : undefined;
  const accountId = req.query.account_id as string | undefined;
  const statement = await getLedgerStatement(req.user!._id as Types.ObjectId, { from, to, accountId });
  return sendSuccess(res, statement, 'Ledger statement retrieved');
});

reportsRouter.get('/income-statement', async (req: Request, res: Response) => {
  const from = req.query.from ? new Date(req.query.from as string) : undefined;
  const to = req.query.to ? new Date(req.query.to as string) : undefined;
  const summary = await getDashboardSummary(req.user!._id as Types.ObjectId, from, to);
  return sendSuccess(
    res,
    {
      total_income: summary.total_income,
      total_expenses: summary.total_expenses,
      net_surplus: summary.net_cash_flow,
      expense_breakdown: summary.top_categories,
      monthly_series: summary.monthly_series,
    },
    'Income statement generated'
  );
});

reportsRouter.get('/balance-sheet', async (req: Request, res: Response) => {
  const summary = await getDashboardSummary(req.user!._id as Types.ObjectId);
  return sendSuccess(
    res,
    {
      total_assets: summary.total_assets,
      total_liabilities: summary.total_liabilities,
      net_worth: summary.net_worth,
    },
    'Balance sheet generated'
  );
});

reportsRouter.get('/export/excel', async (req: Request, res: Response) => {
  const from = req.query.from ? new Date(req.query.from as string) : undefined;
  const to = req.query.to ? new Date(req.query.to as string) : undefined;
  const buffer = await generateLedgerWorkbook(req.user!._id as Types.ObjectId, { from, to });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="mypocket-ledger.xlsx"');
  return res.send(buffer);
});
