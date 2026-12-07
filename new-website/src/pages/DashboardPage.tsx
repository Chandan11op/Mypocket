import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { ArrowDownLeft, ArrowUpRight, Landmark, Wallet } from 'lucide-react';
import { api } from '../services/api';
import { formatDate, formatINR } from '../utils/format';

interface DashboardSummary {
  current_balance: string;
  total_income: string;
  total_expenses: string;
  net_worth: string;
  monthly_series: Array<{ month: string; income: string; expense: string }>;
  top_categories: Array<{ name: string; amount: string }>;
  recent_transactions: Array<{
    id: string;
    date: string;
    transaction_type: string;
    description: string;
    person_name: string | null;
    amount: string;
  }>;
}

export function DashboardPage() {
  const { data, isLoading, isError } = useQuery<DashboardSummary>({
    queryKey: ['dashboard-summary'],
    queryFn: async () => (await api.get('/ledger/summary')).data.data,
  });

  if (isLoading) {
    return <div className="animate-pulse space-y-4"><div className="h-28 bg-zinc-200 dark:bg-zinc-800 rounded-xl" /></div>;
  }

  if (isError || !data) {
    return <div className="p-4 rounded-xl bg-rose-50 text-rose-700 text-sm">Failed to load financial summary.</div>;
  }

  const cards = [
    { label: 'Cash Surplus (Income - Expense)', value: formatINR(data.current_balance), icon: Wallet, color: 'text-teal-700' },
    { label: 'Net Worth (Assets - Liabilities)', value: formatINR(data.net_worth), icon: Landmark, color: 'text-indigo-600' },
    { label: 'Total Income', value: formatINR(data.total_income), icon: ArrowDownLeft, color: 'text-emerald-600' },
    { label: 'Total Expenses', value: formatINR(data.total_expenses), icon: ArrowUpRight, color: 'text-rose-600' },
  ];

  const chartData = data.monthly_series.map((m) => ({
    month: m.month,
    Income: parseFloat(m.income),
    Expense: parseFloat(m.expense),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Financial Overview</h1>
        <p className="text-sm text-zinc-500">All balances are computed deterministically from your double-entry ledger.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 mb-2">
              <span>{c.label}</span>
              <c.icon className={`h-4 w-4 ${c.color}`} />
            </div>
            <div className="text-xl font-bold">{c.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <h2 className="text-sm font-semibold mb-4">Monthly Income vs Expense</h2>
          {chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-zinc-500">No posted transactions yet.</div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="Income" fill="#0f766e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Expense" fill="#e11d48" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <h2 className="text-sm font-semibold mb-4">Recent Transactions</h2>
          {data.recent_transactions.length === 0 ? (
            <p className="text-sm text-zinc-500">No recent activity.</p>
          ) : (
            <div className="space-y-3">
              {data.recent_transactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between text-sm border-b border-zinc-100 dark:border-zinc-800 pb-2 last:border-0">
                  <div>
                    <div className="font-medium">{tx.description}</div>
                    <div className="text-xs text-zinc-500">{formatDate(tx.date)} • {tx.transaction_type}</div>
                  </div>
                  <div className="font-semibold">{formatINR(tx.amount)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
