/** Shape of the `user` field each client publishes in Yjs awareness. */
export type PresenceUser = {
  id: string;
  name: string;
  color: string;
  avatarUrl: string | null;
  idle: boolean;
};
