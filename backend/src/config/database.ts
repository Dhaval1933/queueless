import mongoose from 'mongoose';
import { env } from './env';

const READY_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export interface DatabaseStatus {
  connected: boolean;
  state: string;
  name: string | null;
  replicaSet: boolean;
}

export const checkReplicaSetSupport = async (): Promise<boolean> => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }

  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    return Boolean(hello && typeof hello.setName === 'string' && hello.setName.length > 0);
  } catch {
    return false;
  }
};

export const connectDatabase = async (): Promise<void> => {
  mongoose.set('strictQuery', true);

  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 10000,
  });

  const { name, host } = mongoose.connection;
  const replicaSet = await checkReplicaSetSupport();
  console.log(
    `[database] Connected to MongoDB (db: ${name}, host: ${host}, replicaSet: ${replicaSet})`
  );
};

export const disconnectDatabase = async (): Promise<void> => {
  await mongoose.disconnect();
  console.log('[database] Disconnected from MongoDB');
};

export const getDatabaseStatus = async (): Promise<DatabaseStatus> => {
  const readyState = mongoose.connection.readyState;
  const state = READY_STATE_LABELS[readyState] ?? 'unknown';

  if (readyState !== 1 || !mongoose.connection.db) {
    return {
      connected: false,
      state,
      name: mongoose.connection.name || null,
      replicaSet: false,
    };
  }

  try {
    await mongoose.connection.db.admin().ping();
    const replicaSet = await checkReplicaSetSupport();
    return {
      connected: true,
      state,
      name: mongoose.connection.name || null,
      replicaSet,
    };
  } catch {
    return {
      connected: false,
      state: 'ping_failed',
      name: mongoose.connection.name || null,
      replicaSet: false,
    };
  }
};
