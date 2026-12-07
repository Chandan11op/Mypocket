import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RotateCcw, Search } from 'lucide-react';
import { api } from '../services/api';
import { formatDate, formatINR } from '../utils/format';

interface Transaction {
  id: string;
  date: string;
  transaction_type: 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'REVERSAL';
  status: 'POSTED' | 'REVERSED';
  description: string;
  person_name: string | null;
  amount: string;
}

export function TransactionsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');

  const { data, isLoading } = useQuery<{ transactions: Transaction[] }>({
    queryKey: ['transactions', search],
    queryFn: async () => (await api.get('/transactions', { params: { search: search || undefined } })).data.data,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post(
        '/transactions',
        { type, amount, date, description },
        { headers: { 'Idempotency-Key': crypto.randomUUID() } }
      ),
    onSuccess: () => {
      setAmount('');
      setDescription('');
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      qc.invalidateQueries({ queryKey: ['ledger-statement'] });
    },
  });

  const reverseMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/transactions/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      qc.invalidateQueries({ queryKey: ['ledger-statement'] });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Transactions</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <select
          value={type}
          onChange={(e) => setType(e.target.value as 'INCOME' | 'EXPENSE')}
          className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
        >
          <option value="EXPENSE">Expense</option>
          <option value="INCOME">Income</option>
        </select>
        <input
          type="number"
          step="0.01"
          placeholder="Amount (INR)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
          className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
        />
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
          className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
        />
        <input
          type="text"
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
        />
        <button
          type="submit"
          disabled={createMutation.isPending}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium"
        >
          <Plus className="h-4 w-4" />
          Add Entry
        </button>
      </form>

      <div className="relative">
        <Search className="h-4 w-4 absolute left-3 top-3 text-zinc-400" />
        <input
          type="text"
          placeholder="Search transactions..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm"
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-sm text-zinc-500">Loading transactions...</div>
        ) : !data?.transactions.length ? (
          <div className="p-6 text-sm text-zinc-500">No transactions found.</div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Description</th>
                <th className="p-3">Type</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Amount</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.transactions.map((tx) => (
                <tr key={tx.id} className="border-b border-zinc-100 dark:border-zinc-800 last:border-0">
                  <td className="p-3 whitespace-nowrap">{formatDate(tx.date)}</td>
                  <td className="p-3">{tx.description}</td>
                  <td className="p-3">{tx.transaction_type}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded text-xs ${tx.status === 'POSTED' ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500'}`}>
                      {tx.status}
                    </span>
                  </td>
                  <td className="p-3 text-right font-medium">{formatINR(tx.amount)}</td>
                  <td className="p-3 text-right">
                    {tx.status === 'POSTED' && tx.transaction_type !== 'REVERSAL' && (
                      <button
                        onClick={() => reverseMutation.mutate(tx.id)}
                        title="Reverse transaction"
                        className="text-rose-600 hover:text-rose-700 p-1"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
