import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { api } from '../services/api';

interface ChatMsg {
  _id?: string;
  role: 'user' | 'assistant';
  content: string;
}

export function AssistantPage() {
  const qc = useQueryClient();
  const [message, setMessage] = useState('');

  const { data } = useQuery<{ messages: ChatMsg[] }>({
    queryKey: ['ai-history'],
    queryFn: async () => (await api.get('/ai/history')).data.data,
  });

  const sendMutation = useMutation({
    mutationFn: async (text: string) => api.post('/ai/chat', { message: text }),
    onSuccess: () => {
      setMessage('');
      qc.invalidateQueries({ queryKey: ['ai-history'] });
    },
  });

  return (
    <div className="space-y-4 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Financial Assistant</h1>
        <p className="text-sm text-zinc-500">Powered by deterministic backend ledger summaries.</p>
      </div>

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 h-96 overflow-y-auto space-y-3">
        {!data?.messages.length ? (
          <div className="text-sm text-zinc-500">Ask about your current balance, monthly expenses, or top spending categories.</div>
        ) : (
          data.messages.map((m, idx) => (
            <div
              key={m._id || idx}
              className={`p-3 rounded-lg text-sm max-w-[85%] ${
                m.role === 'user' ? 'ml-auto bg-teal-700 text-white' : 'bg-zinc-100 dark:bg-zinc-800'
              }`}
            >
              {m.content}
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (message.trim()) sendMutation.mutate(message.trim());
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          placeholder="Ask a financial question..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="flex-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm"
        />
        <button
          type="submit"
          disabled={sendMutation.isPending}
          className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium flex items-center gap-2"
        >
          <Send className="h-4 w-4" />
          Send
        </button>
      </form>
    </div>
  );
}
