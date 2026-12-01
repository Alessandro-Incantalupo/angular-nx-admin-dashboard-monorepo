import { createApp } from './app';
import { connect } from './db/client';
import { readEnv } from './env';

const env = readEnv();
const { db } = connect(env.DATABASE_URL);
const app = createApp(db, env);

Bun.serve({
  fetch: app.fetch,
  port: env.PORT,
  // Bun closes a connection after 10 s without bytes. A local model can think
  // longer than that before the first token of an /ai/run stream (max 255).
  idleTimeout: 120,
});

console.log(JSON.stringify({ msg: 'api listening', port: env.PORT }));
