import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { rateLimiter } from 'hono-rate-limiter';
import ai from './ai/run';
import { type Auth, createAuth } from './auth';
import { createUsersStore, type UsersStore } from './data/users-store';
import type { Db } from './db/client';
import { type Env, githubFrom } from './env';
import { type AppEnv, sameOriginWrites, session } from './lib/access';
import { problem } from './lib/problem';
import { createThrottle } from './lib/throttle';
import { authRoutes } from './routes/auth';
import { usersRoutes } from './routes/users';

/**
 * The API, served under `/api`. The browser reaches it on the front end's own
 * origin (the dev server's proxy locally, the Worker in production), so the
 * session cookie is first-party and no CORS is needed.
 */
export function createApp(
  db: Db,
  env: Env,
  /** Tests pass their own users list, and an auth they can watch. */
  options: { users?: UsersStore; auth?: Auth } = {}
) {
  const auth =
    options.auth ??
    createAuth({
      db,
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.FRONTEND_ORIGIN[0],
      trustedOrigins: env.FRONTEND_ORIGIN,
      github: githubFrom(env),
    });
  const throttle = createThrottle(db, env.BETTER_AUTH_SECRET);
  const users = options.users ?? createUsersStore({ hourlyReset: true });

  const app = new Hono<AppEnv>().basePath('/api');

  app.use(async (c, next) => {
    await next();
    // Answers carry account data: no shared cache (CDN, proxy) may keep them.
    c.header('Cache-Control', 'no-store');
  });
  app.use(sameOriginWrites(env.FRONTEND_ORIGIN));
  app.use(bodyLimit({ maxSize: 32 * 1024, onError: c => problem(c, 413) }));
  app.use(session(auth));

  // Writes per signed-in account, in memory: the API runs as one instance.
  // The login limit, which matters more, counts in Postgres (throttle.ts).
  const writeLimit = rateLimiter<AppEnv>({
    windowMs: 5 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-6',
    keyGenerator: c => c.get('user')?.id ?? 'anonymous',
    skip: c => c.req.method === 'GET',
  });
  app.use('/users/*', writeLimit);

  app.get('/', c => c.text('🟢 API is alive'));
  app.route('/auth', authRoutes({ auth, throttle, env }));
  app.route('/users', usersRoutes(users));
  // The assistant runs on a local model only for now (docs/plan/hashbrown-feature.md).
  if (env.AI_PROVIDER === 'ollama') app.route('/ai', ai);

  app.notFound(c => problem(c, 404));
  app.onError((err, c) => {
    // The error's name only: no request data, no stack in the response.
    console.error(JSON.stringify({ level: 'error', error: err.name }));
    return problem(c, 500);
  });

  return app;
}

export type App = ReturnType<typeof createApp>;
