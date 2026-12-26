import { Mic } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
interface Props {
    matchId: string;
}
interface QaItem {
    q: string;
    a: string;
}
const QUICK_PROMPTS = [
    'Who is the top scorer?',
    'What is the run rate?',
    'Who took the most wickets?',
    'What was the biggest over?',
];
export function AskMatchPanel({ matchId }: Props) {
    const [question, setQuestion] = useState('');
    const [loading, setLoading] = useState(false);
    const [listening, setListening] = useState(false);
    const [history, setHistory] = useState<QaItem[]>([]);
    const [error, setError] = useState<string | null>(null);
    const ask = async (q: string) => {
        const trimmed = q.trim();
        if (!trimmed)
            return;
        setLoading(true);
        setError(null);
        try {
            const res = await api.askMatch(matchId, trimmed);
            setHistory((prev) => [{ q: trimmed, a: res.answer }, ...prev]);
            setQuestion('');
        }
        catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to ask the match');
        }
        finally {
            setLoading(false);
        }
    };
    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        void ask(question);
    };
    const startVoice = () => {
        const win = window as unknown as {
            SpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                onresult: ((e: {
                    results: ArrayLike<ArrayLike<{
                        transcript: string;
                    }>>;
                }) => void) | null;
                onerror: (() => void) | null;
                onend: (() => void) | null;
                start: () => void;
            };
            webkitSpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                onresult: ((e: {
                    results: ArrayLike<ArrayLike<{
                        transcript: string;
                    }>>;
                }) => void) | null;
                onerror: (() => void) | null;
                onend: (() => void) | null;
                start: () => void;
            };
        };
        const SpeechCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
        if (!SpeechCtor) {
            setError('Voice input is not supported in this browser.');
            return;
        }
        const recognition = new SpeechCtor();
        recognition.lang = 'en-IN';
        recognition.interimResults = false;
        setListening(true);
        setError(null);
        recognition.onresult = (event) => {
            const transcript = event.results[0]?.[0]?.transcript ?? '';
            if (transcript) {
                setQuestion(transcript);
                void ask(transcript);
            }
        };
        recognition.onerror = () => {
            setListening(false);
            setError('Could not capture voice input.');
        };
        recognition.onend = () => setListening(false);
        recognition.start();
    };
    return (<section aria-label="Ask the match AI" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Ask the Match (AI)</h2>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((p) => (<button key={p} type="button" onClick={() => void ask(p)} disabled={loading} className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-500">
            {p}
          </button>))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input type="text" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about scores, top scorer, run rate…" aria-label="Question about the match" className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"/>
        <button type="button" onClick={startVoice} aria-label="Ask using voice" title="Voice Ask" className={`rounded-lg border px-2.5 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 ${listening
            ? 'border-rose-400 bg-rose-50 text-rose-700 animate-pulse'
            : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}>
          <Mic className="h-4 w-4"/>
        </button>
        <button type="submit" disabled={loading} className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-400">
          {loading ? '…' : 'Ask'}
        </button>
      </form>

      {error && (<p role="alert" className="text-xs text-rose-600">
          {error}
        </p>)}

      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
        {history.map((item, i) => (<div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
            <p className="font-semibold text-emerald-700">Q: {item.q}</p>
            <p className="mt-1 text-slate-700">{item.a}</p>
          </div>))}
      </div>
    </section>);
}
