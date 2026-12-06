import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import { WebSocket, WebSocketServer } from 'ws';
import * as Y from 'yjs';
import { HttpError } from '@/lib/http-error';
import { consumeWsToken } from '@/services/auth-service';
import { getDocumentWithRole } from '@/services/document-service';
import { createVersion, FRAGMENT, loadDocState, saveDocState } from '@/ws/persistence';

// Message types of the y-websocket protocol.
const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const MESSAGE_QUERY_AWARENESS = 3;

const SAVE_DEBOUNCE_MS = 2000;
const UNLOAD_GRACE_MS = 30_000;
const PING_INTERVAL_MS = 30_000;
const AUTO_VERSION_INTERVAL_MS = 5 * 60 * 1000;

/** Close codes the client acts on. */
export const CLOSE_UNAUTHORIZED = 4001;
export const CLOSE_FORBIDDEN = 4003;
export const CLOSE_NOT_FOUND = 4004;
/** The user's role changed; the client refetches its role and reconnects. */
export const CLOSE_ACCESS_CHANGED = 4009;

/** `userId` is null for anonymous visitors of public documents. */
type Conn = { userId: string | null; readOnly: boolean; awarenessIds: Set<number>; alive: boolean };

class Room {
  readonly doc = new Y.Doc();
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  readonly conns = new Map<WebSocket, Conn>();
  private saveTimer: NodeJS.Timeout | null = null;
  private unloadTimer: NodeJS.Timeout | null = null;
  private dirty = false;
  // Auto-versioning: snapshot every few minutes while someone is editing.
  private lastVersionAt = Date.now();
  private lastEditorId: string | null = null;
  private editedSinceVersion = false;

  constructor(
    readonly slug: string,
    readonly documentId: string,
  ) {
    this.awareness.setLocalState(null); // the server has no presence of its own

    this.doc.on('update', (update: Uint8Array, origin: unknown) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      this.broadcast(encoding.toUint8Array(encoder), origin);
      const editor = origin instanceof WebSocket ? this.conns.get(origin) : undefined;
      if (editor?.userId) {
        this.lastEditorId = editor.userId;
        this.editedSinceVersion = true;
      }
      this.scheduleSave();
    });

    this.awareness.on(
      'update',
      (
        { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
        origin: unknown,
      ) => {
        const conn = origin instanceof WebSocket ? this.conns.get(origin) : undefined;
        if (conn) {
          added.forEach((id) => conn.awarenessIds.add(id));
          removed.forEach((id) => conn.awarenessIds.delete(id));
        }
        const changed = [...added, ...updated, ...removed];
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
        encoding.writeVarUint8Array(
          encoder,
          awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed),
        );
        this.broadcast(encoding.toUint8Array(encoder));
      },
    );
  }

  private broadcast(message: Uint8Array, except?: unknown) {
    for (const ws of this.conns.keys()) {
      if (ws !== except && ws.readyState === WebSocket.OPEN) ws.send(message);
    }
  }

  private scheduleSave() {
    this.dirty = true;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), SAVE_DEBOUNCE_MS);
  }

  async save() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.dirty) return;
    this.dirty = false;
    try {
      await saveDocState(this.documentId, this.doc);
      await this.maybeAutoVersion();
    } catch (err) {
      console.error(`Failed to persist document ${this.slug}:`, err);
    }
  }

  private async maybeAutoVersion() {
    if (!this.editedSinceVersion || !this.lastEditorId) return;
    if (Date.now() - this.lastVersionAt < AUTO_VERSION_INTERVAL_MS) return;
    await createVersion(
      this.documentId,
      Y.encodeStateAsUpdate(this.doc),
      'AUTO',
      this.lastEditorId,
    );
    this.markVersioned();
  }

  markVersioned() {
    this.lastVersionAt = Date.now();
    this.editedSinceVersion = false;
  }

  /**
   * Puts the body of a snapshot into the document, as a normal Yjs change
   * every client receives: `replace` swaps the whole body, `append` adds to
   * the end.
   */
  async insertContent(state: Uint8Array, mode: 'replace' | 'append') {
    const source = new Y.Doc();
    Y.applyUpdate(source, state);
    const from = source.getXmlFragment(FRAGMENT);
    const to = this.doc.getXmlFragment(FRAGMENT);
    this.doc.transact(() => {
      if (mode === 'replace') to.delete(0, to.length);
      to.insert(
        to.length,
        from.toArray().map((node) => (node as Y.XmlElement | Y.XmlText).clone()),
      );
    });
    source.destroy();
    await this.save();
  }

  /** Starts the unload countdown for a room opened without clients (e.g. by a REST call). */
  releaseIfIdle() {
    if (this.conns.size === 0 && !this.unloadTimer) {
      this.unloadTimer = setTimeout(() => void unloadRoom(this), UNLOAD_GRACE_MS);
    }
  }

  /** Drops unsaved changes, for a document that no longer exists. */
  discard() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.dirty = false;
  }

  join(ws: WebSocket, userId: string | null, readOnly: boolean) {
    if (this.unloadTimer) clearTimeout(this.unloadTimer);
    this.unloadTimer = null;
    const conn: Conn = { userId, readOnly, awarenessIds: new Set(), alive: true };
    this.conns.set(ws, conn);

    ws.on('pong', () => (conn.alive = true));
    ws.on('message', (data: Buffer) => {
      try {
        this.handleMessage(ws, conn, new Uint8Array(data));
      } catch (err) {
        console.error('Bad Yjs message:', err);
      }
    });
    ws.on('close', () => this.leave(ws));

    // Start the sync handshake and send current presence.
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeSyncStep1(encoder, this.doc);
    ws.send(encoding.toUint8Array(encoder));

    const states = this.awareness.getStates();
    if (states.size > 0) {
      const aw = encoding.createEncoder();
      encoding.writeVarUint(aw, MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(
        aw,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, [...states.keys()]),
      );
      ws.send(encoding.toUint8Array(aw));
    }
  }

  private handleMessage(ws: WebSocket, conn: Conn, message: Uint8Array) {
    const decoder = decoding.createDecoder(message);
    const encoder = encoding.createEncoder();
    const type = decoding.readVarUint(decoder);

    if (type === MESSAGE_SYNC) {
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      const syncType = decoding.readVarUint(decoder);
      if (syncType === syncProtocol.messageYjsSyncStep1) {
        syncProtocol.readSyncStep1(decoder, encoder, this.doc);
      } else if (!conn.readOnly) {
        // Step 2 and updates carry document changes; viewers may not send them.
        syncProtocol.readSyncStep2(decoder, this.doc, ws);
      }
      if (encoding.length(encoder) > 1) ws.send(encoding.toUint8Array(encoder));
    } else if (type === MESSAGE_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(
        this.awareness,
        decoding.readVarUint8Array(decoder),
        ws,
      );
    } else if (type === MESSAGE_QUERY_AWARENESS) {
      encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(
        encoder,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, [
          ...this.awareness.getStates().keys(),
        ]),
      );
      ws.send(encoding.toUint8Array(encoder));
    }
  }

  private leave(ws: WebSocket) {
    const conn = this.conns.get(ws);
    if (!conn) return;
    this.conns.delete(ws);
    awarenessProtocol.removeAwarenessStates(this.awareness, [...conn.awarenessIds], null);

    if (this.conns.size === 0) {
      void this.save();
      // Grace period covers page reloads and brief network drops.
      this.unloadTimer = setTimeout(() => void unloadRoom(this), UNLOAD_GRACE_MS);
    }
  }

  pingAll() {
    for (const [ws, conn] of this.conns) {
      if (!conn.alive) {
        ws.terminate();
        continue;
      }
      conn.alive = false;
      ws.ping();
    }
  }
}

// Promise map so concurrent first joins share one load.
const rooms = new Map<string, Promise<Room>>();

function getRoom(slug: string, documentId: string): Promise<Room> {
  let room = rooms.get(slug);
  if (!room) {
    room = (async () => {
      const r = new Room(slug, documentId);
      await loadDocState(documentId, r.doc);
      return r;
    })();
    room.catch(() => rooms.delete(slug));
    rooms.set(slug, room);
  }
  return room;
}

async function unloadRoom(room: Room) {
  if (room.conns.size > 0) return;
  await room.save();
  if (room.conns.size > 0) return; // someone rejoined while saving
  rooms.delete(room.slug);
  room.awareness.destroy();
  room.doc.destroy();
}

/** Saves every open room; call before the process exits. */
export async function flushAllRooms(): Promise<void> {
  const all = await Promise.allSettled(rooms.values());
  await Promise.all(all.map((r) => (r.status === 'fulfilled' ? r.value.save() : null)));
}

/**
 * Runs `fn` against the live room, loading it from Postgres if nobody has the
 * document open. Rooms opened this way unload after the usual grace period.
 */
export async function withRoom<T>(
  slug: string,
  documentId: string,
  fn: (room: Room) => Promise<T>,
): Promise<T> {
  const room = await getRoom(slug, documentId);
  try {
    return await fn(room);
  } finally {
    room.releaseIfIdle();
  }
}

/**
 * Tells open clients to refetch comments by bumping a counter in the shared
 * doc. No-op when nobody has the document open.
 */
export async function notifyCommentsChanged(slug: string) {
  const room = await rooms.get(slug)?.catch(() => null);
  room?.doc.getMap('meta').set('commentsRev', Date.now());
}

/**
 * Re-checks every open connection's access after sharing settings change.
 * Connections that lost access are closed; those whose role changed are
 * closed with CLOSE_ACCESS_CHANGED so the client reconnects with the new role.
 */
export async function recheckAccess(slug: string) {
  const room = await rooms.get(slug)?.catch(() => null);
  if (!room) return;
  // ponytail: one query per connection; batch by user if rooms get large.
  await Promise.all(
    [...room.conns].map(async ([ws, conn]) => {
      try {
        const { role } = await getDocumentWithRole(slug, conn.userId);
        if ((role === 'VIEWER') !== conn.readOnly)
          ws.close(CLOSE_ACCESS_CHANGED, 'Your access changed');
      } catch {
        ws.close(CLOSE_FORBIDDEN, 'You no longer have access to this document');
      }
    }),
  );
}

/** Disconnects everyone from a deleted document without saving it. */
export async function closeDeletedRoom(slug: string) {
  const room = await rooms.get(slug)?.catch(() => null);
  if (!room) return;
  room.discard();
  for (const ws of room.conns.keys()) ws.close(CLOSE_NOT_FOUND, 'Document deleted');
}

const PATH_PREFIX = '/yjs/';

export function attachYjsServer(server: Server): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 10 * 1024 * 1024 });

  const reject = (
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
    code: number,
    reason: string,
  ) => wss.handleUpgrade(req, socket, head, (ws) => ws.close(code, reason));

  server.on('upgrade', async (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith(PATH_PREFIX)) {
      socket.destroy();
      return;
    }
    const slug = decodeURIComponent(url.pathname.slice(PATH_PREFIX.length));
    const token = url.searchParams.get('token');

    try {
      // No token means an anonymous visitor, who may only view public documents.
      const user = token ? await consumeWsToken(token) : null;
      if (token && !user) return reject(req, socket, head, CLOSE_UNAUTHORIZED, 'Unauthorized');
      const userId = user?.userId ?? null;

      const { document, role } = await getDocumentWithRole(slug, userId);
      const room = await getRoom(slug, document.id);
      wss.handleUpgrade(req, socket, head, (ws) => room.join(ws, userId, role === 'VIEWER'));
    } catch (err) {
      if (err instanceof HttpError) {
        const code = err.status === 403 ? CLOSE_FORBIDDEN : CLOSE_NOT_FOUND;
        return reject(req, socket, head, code, err.message);
      }
      console.error('WebSocket upgrade failed:', err);
      socket.destroy();
    }
  });

  const ping = setInterval(async () => {
    for (const room of await Promise.allSettled(rooms.values())) {
      if (room.status === 'fulfilled') room.value.pingAll();
    }
  }, PING_INTERVAL_MS);
  server.on('close', () => clearInterval(ping));
}
