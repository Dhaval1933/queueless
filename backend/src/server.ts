import http from 'node:http';
import app from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/database';
import { closeSocketServer, initSocketServer } from './config/socket';

const startServer = async (): Promise<void> => {
  await connectDatabase();

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    console.log(`[server] QueueLess backend listening on http://localhost:${env.port}`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`[server] Received ${signal}. Shutting down gracefully...`);
    await closeSocketServer();
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
};

startServer().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});
