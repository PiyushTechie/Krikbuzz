import type { ChatMessage, User } from '@krikbuzz/shared';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../lib/api';

interface Props {
  matchId: string;
  messages: ChatMessage[];
  user: User | null;
  onRequireAuth: () => void;
}

export function ChatPanel({ matchId, messages, user, onRequireAuth }: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setError(null);
    try {
      await api.sendChat(matchId, trimmed);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setError(`Blocked by AI moderation: ${String(err.data?.reason ?? err.message)}`);
        } else if (err.status === 429) {
          setError('Slow down! Max 5 messages every 10 seconds.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Could not send message.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Fan chat"
      className="flex h-[420px] flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Fan Chat</h2>
        <span className="text-[10px] text-slate-500">AI moderated · 5/10s limit</span>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No messages yet. Start the banter!
          </p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-emerald-700">{m.userName}</span>
                <span className="text-[10px] text-slate-400">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-800">{m.text}</p>
            </div>
          ))
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700"
        >
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-2.5 flex gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'Say something about the match…' : 'Sign in to chat'}
          aria-label="Chat message"
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        />
        <button
          type="submit"
          disabled={sending}
          className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          Send
        </button>
      </form>
    </section>
  );
}
