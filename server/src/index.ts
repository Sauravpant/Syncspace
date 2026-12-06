import { createServer } from 'node:http';
import { app } from '@/app';
import { PORT } from '@/config';
import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { attachYjsServer, flushAllRooms } from '@/ws/yjs-server';

await redis.connect();

const server = createServer(app);
attachYjsServer(server);

server.listen(PORT, () => {
  console.log(`SyncSpace server listening on http://localhost:${PORT}`);
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, saving open documents…`);
  server.close();
  await flushAllRooms();
  await Promise.allSettled([redis.quit(), prisma.$disconnect()]);
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
