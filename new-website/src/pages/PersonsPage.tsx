import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { api } from '../services/api';

interface Person {
  id: string;
  name: string;
  phone?: string;
  email?: string;
}

export function PersonsPage() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  const { data, isLoading } = useQuery<{ persons: Person[] }>({
    queryKey: ['persons'],
    queryFn: async () => (await api.get('/persons')).data.data,
  });

  const addMutation = useMutation({
    mutationFn: async () => api.post('/persons', { name, phone: phone || undefined }),
    onSuccess: () => {
      setName('');
      setPhone('');
      qc.invalidateQueries({ queryKey: ['persons'] });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Counterparties</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          addMutation.mutate();
        }}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          placeholder="Person Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="flex-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
        />
        <input
          type="tel"
          placeholder="Phone (optional)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="flex-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
        />
        <button
          type="submit"
          disabled={addMutation.isPending}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium"
        >
          <UserPlus className="h-4 w-4" />
          Add Person
        </button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <div className="text-sm text-zinc-500">Loading...</div>
        ) : !data?.persons.length ? (
          <div className="text-sm text-zinc-500">No counterparties added yet.</div>
        ) : (
          data.persons.map((p) => (
            <div key={p.id} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
              <div className="font-semibold">{p.name}</div>
              {p.phone && <div className="text-xs text-zinc-500 mt-1">{p.phone}</div>}
              {p.email && <div className="text-xs text-zinc-500">{p.email}</div>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
