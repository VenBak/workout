import { MongoClient } from 'mongodb';

let ready = null;

/** One shared connection per running server instance */
export function db() {
  if (!ready) {
    ready = connect().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

async function connect() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  const client = new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 });
  await client.connect();
  const d = client.db(process.env.MONGODB_DB || 'hub');
  await d.collection('users').createIndex({ username: 1 }, { unique: true });
  await d.collection('sessions').createIndex({ userId: 1 });
  // Clean-up only: expiry is also checked in code
  for (const c of ['sessions', 'limits', 'codes']) {
    await d.collection(c).createIndex({ expires: 1 }, { expireAfterSeconds: 0 }).catch(() => {});
  }
  return d;
}
