"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateLedgerWorkbook = generateLedgerWorkbook;
const exceljs_1 = __importDefault(require("exceljs"));
const accountingService_1 = require("./accountingService");
async function generateLedgerWorkbook(userId, options) {
    const statement = await (0, accountingService_1.getLedgerStatement)(userId, options);
    const workbook = new exceljs_1.default.Workbook();
    workbook.creator = 'MyPocket 2.0';
    workbook.created = new Date();
    const sheet = workbook.addWorksheet('Ledger Statement');
    sheet.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Type', key: 'type', width: 18 },
        { header: 'Description', key: 'description', width: 35 },
        { header: 'Counterparty', key: 'person', width: 20 },
        { header: 'Debit (INR)', key: 'debit', width: 15 },
        { header: 'Credit (INR)', key: 'credit', width: 15 },
        { header: 'Running Balance (INR)', key: 'balance', width: 20 },
    ];
    sheet.addRow({
        date: '',
        type: 'OPENING',
        description: 'Opening Balance',
        person: '',
        debit: '',
        credit: '',
        balance: statement.opening_balance,
    });
    for (const row of statement.entries) {
        sheet.addRow({
            date: new Date(row.date).toISOString().slice(0, 10),
            type: row.transaction_type,
            description: row.description,
            person: row.person_name || '',
            debit: row.debit,
            credit: row.credit,
            balance: row.running_balance,
        });
    }
    sheet.addRow({
        date: '',
        type: 'CLOSING',
        description: 'Closing Balance',
        person: '',
        debit: '',
        credit: '',
        balance: statement.closing_balance,
    });
    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
}
//# sourceMappingURL=exportService.js.map