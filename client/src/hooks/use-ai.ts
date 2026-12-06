import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL } from '@/lib/api';

export type AiStatus = 'idle' | 'streaming' | 'done' | 'error';

export type AiState = {
  status: AiStatus;
  text: string;
  provider: string | null;
  error: string | null;
};

type AiEvent = {
  token?: string;
  provider?: string;
  done?: boolean;
  full_text?: string;
  error?: string;
};

const INITIAL: AiState = { status: 'idle', text: '', provider: null, error: null };

/** Streams an AI request from the server's SSE endpoints. Tracks the rate-limit cooldown. */
export function useAi() {
  const [state, setState] = useState<AiState>(INITIAL);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const abortRef = useRef<AbortController | null>(null);

  const cooldown = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [cooldownUntil]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setState((s) => (s.status === 'streaming' ? { ...s, status: s.text ? 'done' : 'idle' } : s));
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setState(INITIAL);
  }, []);

  const run = useCallback(async (path: '/api/ai/complete' | '/api/ai/chat', body: object) => {
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    setState({ status: 'streaming', text: '', provider: null, error: null });
    const fail = (error: string) => setState((s) => ({ ...s, status: 'error', error }));

    try {
      const res = await fetch(`${API_URL}${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: abort.signal,
      });
      if (res.status === 429) {
        const wait = Number(res.headers.get('Retry-After')) || 60;
        setNow(Date.now());
        setCooldownUntil(Date.now() + wait * 1000);
        return fail(`Rate limit reached. Try again in ${wait}s.`);
      }
      if (!res.ok || !res.body) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        return fail(err?.error ?? `AI request failed (${res.status})`);
      }

      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          if (!frame.startsWith('data: ')) continue;
          const event = JSON.parse(frame.slice(6)) as AiEvent;
          if (event.error) return fail(event.error);
          setState((s) => ({
            ...s,
            text: event.done ? (event.full_text ?? s.text) : s.text + (event.token ?? ''),
            provider: event.provider ?? s.provider,
            status: event.done ? 'done' : s.status,
          }));
        }
      }
      setState((s) => (s.status === 'streaming' ? { ...s, status: 'done' } : s));
    } catch (err) {
      if (abort.signal.aborted) return;
      fail(err instanceof Error ? err.message : 'AI request failed');
    }
  }, []);

  return { ...state, cooldown, run, stop, reset };
}
