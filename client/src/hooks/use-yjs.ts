import { useEffect, useState } from 'react';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import { api } from '@/lib/api';

const WS_URL = import.meta.env.VITE_WS_URL ?? 'ws://localhost:3001';

// Close codes sent by the server (see server/src/ws/yjs-server.ts).
const CLOSE_UNAUTHORIZED = 4001;
const CLOSE_FORBIDDEN = 4003;
const CLOSE_NOT_FOUND = 4004;

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export type YjsSession = {
  doc: Y.Doc;
  provider: WebsocketProvider;
  status: ConnectionStatus;
  synced: boolean;
  /** Set when the server refuses access; the provider stops reconnecting. */
  fatalError: string | null;
};

async function fetchWsToken(): Promise<string> {
  return (await api<{ token: string }>('/api/auth/ws-token')).token;
}

/**
 * One Y.Doc + WebsocketProvider per document. Tokens are single-use, so a
 * fresh one is fetched before every (re)connect.
 */
export function useYjs(slug: string): YjsSession | null {
  const [session, setSession] = useState<YjsSession | null>(null);

  useEffect(() => {
    const doc = new Y.Doc();
    const provider = new WebsocketProvider(`${WS_URL}/yjs`, slug, doc, {
      connect: false,
      maxBackoffTime: 10_000,
    });
    let disposed = false;
    const update = (patch: Partial<YjsSession>) => {
      if (!disposed) setSession((s) => (s ? { ...s, ...patch } : s));
    };

    const refreshToken = async () => {
      try {
        provider.params = { token: await fetchWsToken() };
      } catch {
        // Offline or logged out; the provider retries with backoff.
      }
    };

    provider.on('status', ({ status }) => update({ status }));
    provider.on('sync', (synced: boolean) => update({ synced }));
    provider.on('connection-close', (event) => {
      const code = event?.code;
      if (code === CLOSE_FORBIDDEN || code === CLOSE_NOT_FOUND) {
        provider.disconnect();
        update({ fatalError: event?.reason || 'You no longer have access to this document' });
        return;
      }
      // The old token is spent (or was rejected); get a new one for the retry.
      if (code === CLOSE_UNAUTHORIZED || provider.shouldConnect) void refreshToken();
    });

    setSession({ doc, provider, status: 'connecting', synced: false, fatalError: null });
    void refreshToken().then(() => {
      if (!disposed) provider.connect();
    });

    return () => {
      disposed = true;
      provider.destroy();
      doc.destroy();
    };
  }, [slug]);

  return session;
}
