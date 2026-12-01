/**
 * Builds the API for a test on a fresh database, with the three demo
 * accounts seeded as in production, and signs in as each role.
 *
 * The database is an in-memory Postgres (PGlite). With TEST_DATABASE_URL set
 * (a server where that role may create databases, such as the one in
 * docker-compose.yml or the CI service), each harness creates its own
 * database there instead and drops it at the end: only a real Postgres runs
 * requests truly in parallel.
 */
import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { migrate as migratePostgres } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { createApp } from '../src/app';
import { type Auth, createAuth } from '../src/auth';
import { type UsersStore, createUsersStore } from '../src/data/users-store';
import { type Db, connect } from '../src/db/client';
import * as schema from '../src/db/schema';
import { seedDemoAccounts } from '../src/db/seed';
import { type Env, githubFrom, readEnv } from '../src/env';
import { DEMO_EMAILS } from '../src/routes/auth';

export const ROLES = ['anonymous', 'viewer', 'editor', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** The front end's origin: the browser sends it on every write. */
export const ORIGIN = 'https://dashboard.test';
export const DEMO_PASSWORD = 'demo-password-for-tests-only';
export const SECRET = 'test-secret-test-secret-test-secret-123';

/** Credentials that sign in: the demo viewer. */
export const DEMO_LOGIN = {
  email: DEMO_EMAILS.viewer,
  password: DEMO_PASSWORD,
};

const MIGRATIONS = new URL('../drizzle', import.meta.url).pathname;

async function testDatabase(): Promise<{ db: Db; close: () => Promise<void> }> {
  const serverUrl = process.env['TEST_DATABASE_URL'];
  if (!serverUrl) {
    const client = new PGlite();
    const db = drizzlePglite(client, { schema });
    await migratePglite(db, { migrationsFolder: MIGRATIONS });
    return { db: db as unknown as Db, close: () => client.close() };
  }
  const name = `test_${randomBytes(6).toString('hex')}`;
  const admin = postgres(serverUrl, { max: 1, onnotice: () => undefined });
  await admin.unsafe(`create database ${name}`);
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const { db, close } = connect(url.toString(), 20);
  await migratePostgres(db as Parameters<typeof migratePostgres>[0], {
    migrationsFolder: MIGRATIONS,
  });
  return {
    db,
    close: async () => {
      await close();
      await admin.unsafe(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
}

export interface TestApp {
  db: Db;
  auth: Auth;
  env: Env;
  /** The made-up users this app serves, to set up a case directly. */
  users: UsersStore;
  /** A request as the browser sends it through the front end's origin. */
  request: (
    path: string,
    init?: RequestInit & { ip?: string }
  ) => Promise<Response>;
  /** Every `METHOD /path` the app serves, middleware left out. */
  routes: () => string[];
  close: () => Promise<void>;
}

export async function createTestApp(
  overrides: Record<string, string> = {}
): Promise<TestApp> {
  const { db, close } = await testDatabase();
  const env = readEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://unused@localhost/test',
    BETTER_AUTH_SECRET: SECRET,
    FRONTEND_ORIGIN: ORIGIN,
    // One proxy in front (the Worker), so tests choose the client IP.
    TRUSTED_PROXY_HOPS: '1',
    DEMO_PASSWORD,
    // Mount the assistant's routes too, so the walk covers them.
    AI_PROVIDER: 'ollama',
    // A made-up GitHub app: enough to build the redirect to GitHub; no
    // request leaves the test.
    GITHUB_CLIENT_ID: 'test-client-id',
    GITHUB_CLIENT_SECRET: 'test-client-secret',
    ...overrides,
  });
  await seedDemoAccounts(db, {
    secret: SECRET,
    baseURL: ORIGIN,
    password: DEMO_PASSWORD,
  });
  const auth = createAuth({
    db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.FRONTEND_ORIGIN[0],
    trustedOrigins: env.FRONTEND_ORIGIN,
    github: githubFrom(env),
  });
  const users = createUsersStore();
  const app = createApp(db, env, { auth, users });

  let ip = 0;
  return {
    db,
    auth,
    env,
    users,
    request: (path, init = {}) => {
      const { ip: fixedIp, ...rest } = init;
      const headers = new Headers(rest.headers);
      if (!headers.has('origin')) headers.set('origin', ORIGIN);
      // A new client address per request unless the test picks one.
      headers.set(
        'x-forwarded-for',
        fixedIp ?? `198.51.100.${(ip++ % 250) + 1}`
      );
      return Promise.resolve(app.request(path, { ...rest, headers }));
    },
    routes: () => [
      ...new Set(
        app.routes
          .filter(r => r.method !== 'ALL')
          .map(r => `${r.method} ${r.path.replace(/(.)\/$/, '$1')}`)
      ),
    ],
    close,
  };
}

/** A response body as loosely typed JSON, for assertions. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const bodyOf = (res: Response): Promise<any> => res.json();

/** The `name=value` pairs of a response's Set-Cookie headers, to send back. */
export const cookiesOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .map(c => c.split(';')[0])
    .join('; ');

const sessions = new WeakMap<TestApp, Map<Role, string>>();

/**
 * Headers that make a request as `role`: a demo account's session cookie.
 * Sessions are reused across calls; `fresh` signs in again and keeps the new
 * session out of the cache (for a call that ends it, such as logout).
 */
export async function sessionFor(
  t: TestApp,
  role: Role,
  { fresh = false }: { fresh?: boolean } = {}
): Promise<Record<string, string>> {
  if (role === 'anonymous') return {};
  let byRole = sessions.get(t);
  if (!byRole) sessions.set(t, (byRole = new Map()));
  let cookie = fresh ? undefined : byRole.get(role);
  if (!cookie) {
    const res = await t.request('/api/auth/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    if (res.status !== 200) {
      throw new Error(`sign-in as ${role} failed: ${res.status}`);
    }
    cookie = cookiesOf(res);
    if (!fresh) byRole.set(role, cookie);
  }
  return { cookie };
}
