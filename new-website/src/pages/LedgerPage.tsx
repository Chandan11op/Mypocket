import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { api } from '../services/api';
import { formatDate, formatINR } from '../utils/format';

interface LedgerRow {
  id: string;
  date: string;
  transaction_type: string;
  description: string;
  debit: string;
  credit: string;
  running_balance: string;
}

export function LedgerPage() {
  const { data, isLoading } = useQuery<{
    opening_balance: string;
    closing_balance: string;
    entries: LedgerRow[];
  }>({
    queryKey: ['ledger-statement'],
    queryFn: async () => (await api.get('/ledger/statement')).data.data,
  });

  const handleExport = () => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api/v1';
    window.open(`${base}/reports/export/excel`, '_blank');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">General Ledger</h1>
          <p className="text-sm text-zinc-500">Deterministic running balance ordered by date, creation time, and ID.</p>
        </div>
        <button
          onClick={handleExport}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium"
        >
          <Download className="h-4 w-4" />
          Export Excel
        </button>
      </div>

      {data && (
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="text-xs text-zinc-500">Opening Balance</div>
            <div className="text-lg font-bold">{formatINR(data.opening_balance)}</div>
          </div>
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="text-xs text-zinc-500">Closing Balance</div>
            <div className="text-lg font-bold">{formatINR(data.closing_balance)}</div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-sm text-zinc-500">Loading ledger...</div>
        ) : !data?.entries.length ? (
          <div className="p-6 text-sm text-zinc-500">No ledger entries yet.</div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Description</th>
                <th className="p-3 text-right">Debit</th>
                <th className="p-3 text-right">Credit</th>
                <th className="p-3 text-right">Running Balance</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((row) => (
                <tr key={row.id} className="border-b border-zinc-100 dark:border-zinc-800 last:border-0">
                  <td className="p-3 whitespace-nowrap">{formatDate(row.date)}</td>
                  <td className="p-3">{row.description}</td>
                  <td className="p-3 text-right text-rose-600">{formatINR(row.debit)}</td>
                  <td className="p-3 text-right text-emerald-600">{formatINR(row.credit)}</td>
                  <td className="p-3 text-right font-semibold">{formatINR(row.running_balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
