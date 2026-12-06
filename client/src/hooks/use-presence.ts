import { useEffect, useState } from 'react';
import type { WebsocketProvider } from 'y-websocket';
import type { PresenceUser } from '@/types/presence';

/**
 * Other people in the document, one entry per user even if they have several
 * tabs open (a user counts as idle only when every tab is idle).
 */
export function usePresence(provider: WebsocketProvider, selfId: string): PresenceUser[] {
  const [users, setUsers] = useState<PresenceUser[]>([]);

  useEffect(() => {
    const { awareness } = provider;
    const read = () => {
      const byId = new Map<string, PresenceUser>();
      for (const [clientId, state] of awareness.getStates()) {
        const user = state.user as PresenceUser | undefined;
        if (!user?.id || clientId === awareness.clientID || user.id === selfId) continue;
        const seen = byId.get(user.id);
        byId.set(user.id, seen ? { ...seen, idle: seen.idle && user.idle } : user);
      }
      setUsers([...byId.values()]);
    };
    read();
    awareness.on('change', read);
    return () => awareness.off('change', read);
  }, [provider, selfId]);

  return users;
}
