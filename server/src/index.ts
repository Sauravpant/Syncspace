import { createServer } from 'node:http';
import { app } from '@/app';
import { PORT } from '@/config';

const server = createServer(app);

server.listen(PORT, () => {
  console.log(`SyncSpace server listening on http://localhost:${PORT}`);
});
