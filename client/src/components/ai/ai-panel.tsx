import type { Editor, JSONContent } from '@tiptap/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AiInsights } from '@/components/ai/ai-insights';
import { useAi } from '@/hooks/use-ai';
import { api } from '@/lib/api';
import { anchorAt, rangeFromAnchor } from '@/lib/comment-anchors';
import { toast } from '@/stores/toast-store';
import type { CommentSelection } from '@/types/comment';

type AiAction =
  | 'fix'
  | 'rewrite'
  | 'shorten'
  | 'expand'
  | 'translate'
  | 'tone'
  | 'summarize'
  | 'explain'
  | 'continue';

const ACTIONS: { id: AiAction; label: string }[] = [
  { id: 'fix', label: 'Fix grammar' },
  { id: 'rewrite', label: 'Rewrite' },
  { id: 'shorten', label: 'Shorten' },
  { id: 'expand', label: 'Expand' },
  { id: 'summarize', label: 'Summarize' },
  { id: 'explain', label: 'Explain' },
  { id: 'translate', label: 'Translate' },
  { id: 'tone', label: 'Change tone' },
];

const LANGUAGES = [
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Nepali',
  'Japanese',
  'Chinese',
  'English',
];
const TONES = ['professional', 'casual', 'friendly', 'confident', 'academic'];
const PROVIDER_NAMES: Record<string, string> = {
  gemini: 'Gemini',
  groq: 'Groq',
  openrouter: 'OpenRouter',
};
const CONTEXT_CHARS = 6000;

type Request = {
  path: '/api/ai/complete' | '/api/ai/chat';
  body: object;
  /** Where Accept puts the result: the selection (replace) or a cursor (insert). */
  target: CommentSelection | null;
};

type AiPanelProps = {
  editor: Editor;
  slug: string;
  canEdit: boolean;
  onClose: () => void;
};

function docText(editor: Editor, to?: number) {
  return editor.state.doc.textBetween(0, to ?? editor.state.doc.content.size, '\n\n');
}

/** Plain AI text as editor nodes: one paragraph per blank-line-separated block. */
function toContent(text: string): JSONContent[] {
  const blocks = text
    .trim()
    .split(/\n\s*\n/)
    .filter(Boolean);
  if (blocks.length === 1) return [{ type: 'text', text: blocks[0] }];
  return blocks.map((b) => ({ type: 'paragraph', content: [{ type: 'text', text: b }] }));
}

export function AiPanel({ editor, slug, canEdit, onClose }: AiPanelProps) {
  const [tab, setTab] = useState<'assist' | 'insights'>('assist');
  const [selected, setSelected] = useState(() => selectionText(editor));
  const [language, setLanguage] = useState(LANGUAGES[0]!);
  const [tone, setTone] = useState(TONES[0]!);
  const [question, setQuestion] = useState('');
  const [applying, setApplying] = useState(false);
  const ai = useAi();
  const lastRequest = useRef<Request | null>(null);

  // Follow the editor selection; keep the last one while focus is in the panel.
  useEffect(() => {
    const update = () => {
      if (editor.isFocused || !editor.state.selection.empty) setSelected(selectionText(editor));
    };
    editor.on('selectionUpdate', update);
    return () => {
      editor.off('selectionUpdate', update);
    };
  }, [editor]);

  const send = (req: Request) => {
    lastRequest.current = req;
    void ai.run(req.path, req.body);
  };

  const runAction = (action: AiAction) => {
    const { from, to } = editor.state.selection;
    send({
      path: '/api/ai/complete',
      body: {
        slug,
        action,
        selectedText: selected,
        documentContext: action === 'continue' ? docText(editor, to).slice(-CONTEXT_CHARS) : '',
        language,
        tone,
      },
      target: anchorAt(editor.state, action === 'continue' ? to : from, to),
    });
  };

  const ask = (e: FormEvent) => {
    e.preventDefault();
    const message = question.trim();
    if (!message) return;
    send({
      path: '/api/ai/chat',
      body: {
        slug,
        message,
        selectedText: selected,
        documentContext: docText(editor).slice(0, CONTEXT_CHARS * 4),
      },
      target: anchorAt(editor.state, editor.state.selection.from, editor.state.selection.to),
    });
    setQuestion('');
  };

  const accept = async () => {
    const target = lastRequest.current?.target;
    const range = target && rangeFromAnchor(editor.state, target, true);
    if (!range) {
      toast.error('The original text changed. Copy the result instead.');
      return;
    }
    setApplying(true);
    try {
      // Safety net: snapshot the document so the AI edit can be undone from history.
      await api(`/api/documents/${slug}/versions`, {
        method: 'POST',
        body: JSON.stringify({ kind: 'AI' }),
      });
    } catch {
      toast.error('Could not save a version before applying; applied anyway.');
    }
    const current = rangeFromAnchor(editor.state, target, true) ?? range;
    editor.chain().focus().insertContentAt(current, toContent(ai.text)).run();
    setApplying(false);
    ai.reset();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ai.text);
      toast.success('Copied');
    } catch {
      toast.error('Could not copy');
    }
  };

  const busy = ai.status === 'streaming' || ai.cooldown > 0;
  const hasSelection = selected.length > 0;

  return (
    <aside
      aria-label="AI assistant"
      className="flex w-full shrink-0 flex-col border-l border-slate-200 bg-surface sm:w-80"
    >
      <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4">
        <div role="tablist" className="flex gap-1">
          {(['assist', 'insights'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className="rounded-md px-2.5 py-1 text-sm capitalize text-slate-500 hover:text-slate-900 aria-selected:bg-slate-100 aria-selected:font-medium aria-selected:text-slate-900"
            >
              {t === 'assist' ? '✨ Assist' : 'Insights'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI assistant"
          className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          ×
        </button>
      </div>

      {tab === 'insights' ? (
        <AiInsights slug={slug} />
      ) : (
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <section>
            <h3 className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Selected text
            </h3>
            {hasSelection ? (
              <blockquote className="mt-1 line-clamp-4 border-l-2 border-violet-300 pl-2 text-sm text-slate-700">
                {selected}
              </blockquote>
            ) : (
              <p className="mt-1 text-sm text-slate-400">
                Select text in the document to transform it.
              </p>
            )}
          </section>

          {canEdit && (
            <section className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {ACTIONS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    disabled={!hasSelection || busy}
                    onClick={() => runAction(a.id)}
                    className="rounded-md border border-slate-200 px-2 py-1.5 text-sm text-slate-700 hover:border-violet-300 hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction('continue')}
                className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm text-slate-700 hover:border-violet-300 hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Continue writing from cursor
              </button>
              <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-500">
                <label className="flex flex-col gap-0.5">
                  Translate to
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="rounded-md border border-slate-200 px-1.5 py-1 text-sm text-slate-700"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-0.5">
                  Tone
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="rounded-md border border-slate-200 px-1.5 py-1 text-sm capitalize text-slate-700"
                  >
                    {TONES.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              </div>
            </section>
          )}

          <form onSubmit={ask} className="flex gap-1.5">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                hasSelection ? 'Ask about the selection…' : 'Ask anything about this document…'
              }
              aria-label="Ask the AI"
              maxLength={4000}
              className="min-w-0 flex-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-sm focus:border-violet-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !question.trim()}
              aria-label="Send"
              className="rounded-md bg-violet-600 px-3 text-sm font-medium text-white hover:brightness-110 disabled:opacity-40"
            >
              →
            </button>
          </form>

          {ai.cooldown > 0 && (
            <p role="status" className="text-xs text-amber-700">
              Rate limit reached. Try again in {ai.cooldown}s.
            </p>
          )}

          {ai.status !== 'idle' && (
            <section aria-live="polite" className="space-y-2">
              <h3 className="text-xs font-medium uppercase tracking-wide text-slate-500">
                AI response
              </h3>
              {ai.status === 'error' ? (
                <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{ai.error}</p>
              ) : (
                <div className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm text-slate-800">
                  {ai.text}
                  {ai.status === 'streaming' && <span className="ml-0.5 animate-pulse">▊</span>}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {ai.status === 'streaming' ? (
                  <button
                    type="button"
                    onClick={ai.stop}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Stop
                  </button>
                ) : (
                  <>
                    {canEdit && ai.status === 'done' && ai.text && (
                      <button
                        type="button"
                        disabled={applying}
                        onClick={() => void accept()}
                        className="rounded-md bg-violet-600 px-2.5 py-1 text-sm font-medium text-white hover:brightness-110 disabled:opacity-50"
                      >
                        Accept
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={ai.reset}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => lastRequest.current && send(lastRequest.current)}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Retry
                    </button>
                    {ai.text && (
                      <button
                        type="button"
                        onClick={() => void copy()}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-50"
                      >
                        Copy
                      </button>
                    )}
                  </>
                )}
              </div>
              {ai.provider && (
                <p className="text-xs text-slate-400">
                  Powered by {PROVIDER_NAMES[ai.provider] ?? ai.provider}
                </p>
              )}
            </section>
          )}
        </div>
      )}
    </aside>
  );
}

function selectionText(editor: Editor) {
  const { from, to } = editor.state.selection;
  return editor.state.doc.textBetween(from, to, '\n\n').trim();
}
