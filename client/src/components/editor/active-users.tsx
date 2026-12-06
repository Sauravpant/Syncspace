import type { WebsocketProvider } from 'y-websocket';
import { usePresence } from '@/hooks/use-presence';
import type { PresenceUser } from '@/types/presence';

const MAX_VISIBLE = 4;

function Avatar({ user }: { user: PresenceUser }) {
  const label = `${user.name}${user.idle ? ' (idle)' : ''}`;
  return (
    <li title={label} className={`relative ${user.idle ? 'opacity-50' : ''}`}>
      {user.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={label}
          className="h-8 w-8 rounded-full ring-2 ring-surface"
          style={{ boxShadow: `0 0 0 4px ${user.color}` }}
        />
      ) : (
        <span
          role="img"
          aria-label={label}
          className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white ring-2 ring-surface"
          style={{ backgroundColor: user.color }}
        >
          {user.name.charAt(0).toUpperCase()}
        </span>
      )}
    </li>
  );
}

type ActiveUsersProps = { provider: WebsocketProvider; selfId: string };

export function ActiveUsers({ provider, selfId }: ActiveUsersProps) {
  const users = usePresence(provider, selfId);
  if (users.length === 0) return null;
  const visible = users.slice(0, MAX_VISIBLE);
  const extra = users.length - visible.length;

  return (
    <ul
      aria-label={`${users.length} other ${users.length === 1 ? 'person' : 'people'} here`}
      className="flex -space-x-1.5"
    >
      {visible.map((u) => (
        <Avatar key={u.id} user={u} />
      ))}
      {extra > 0 && (
        <li
          title={users
            .slice(MAX_VISIBLE)
            .map((u) => u.name)
            .join(', ')}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-xs font-medium text-slate-700 ring-2 ring-surface"
        >
          +{extra}
        </li>
      )}
    </ul>
  );
}
