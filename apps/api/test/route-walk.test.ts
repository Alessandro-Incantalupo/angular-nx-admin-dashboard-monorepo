/**
 * The route walk: every route the API serves, called as anonymous, viewer,
 * editor and admin, plain and with an escaped letter in the path.
 *
 * The list of routes comes from the app itself (`app.routes`), not from this
 * file: a new route fails here until someone writes down who may call it.
 * The policy below is the "should" column of docs/security.md.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  DEMO_LOGIN,
  ROLES,
  type Role,
  type TestApp,
  createTestApp,
  sessionFor,
} from './harness';

/** Who may call each route, at least. */
const POLICY: Record<string, Role> = {
  'GET /': 'anonymous',
  'POST /auth/login': 'anonymous',
  'GET /users': 'viewer',
  'GET /users/stats': 'viewer',
  'POST /users': 'editor',
  'PUT /users/:id': 'editor',
  'DELETE /users/:id': 'admin',
  'POST /users/reset': 'admin',
  'GET /ai/status': 'viewer',
  'POST /ai/run': 'viewer',
};

const rank = (r: Role) => ROLES.indexOf(r);

/** A body each route accepts when the caller is allowed. */
const BODIES: Record<string, unknown> = {
  // Right credentials: a wrong password answers 401 by design.
  'POST /auth/login': DEMO_LOGIN,
  'POST /users': {
    name: 'Route Walk',
    email: 'route.walk@example.com',
    role: 'user',
    status: 'active',
  },
  'PUT /users/:id': { status: 'active' },
  'POST /users/reset': {},
  // Not a valid run: an allowed caller gets 400 before any model is called.
  'POST /ai/run': {},
};

/**
 * `/users/:id` → an id the seed data has. Each DELETE gets its own id, so an
 * allowed delete never answers 404 because an earlier case removed the row.
 */
let nextDeleteId = 1;
const concrete = (method: string, path: string) =>
  path.replace(/:id\b/g, () =>
    method === 'DELETE' ? String(nextDeleteId++) : '10'
  );

/** The same path with its first letter percent-encoded: `/users` → `/%75sers`. */
const escaped = (path: string) =>
  path.replace(
    /^\/([a-z])/,
    (_, ch: string) => `/%${ch.charCodeAt(0).toString(16)}`
  );

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});

describe('route walk', () => {
  it('has a policy for every route the app serves, and no more', () => {
    expect(t.routes().sort()).toEqual(Object.keys(POLICY).sort());
  });

  const cases = Object.entries(POLICY).flatMap(([route, min]) =>
    ROLES.map(role => ({ route, min, role }))
  );

  describe.each(['plain', 'escaped'] as const)('%s path', variant => {
    it.each(cases)('$route as $role', async ({ route, min, role }) => {
      const [method, pattern] = route.split(' ');
      if (variant === 'escaped' && pattern === '/') return;
      let path = concrete(method, pattern);
      if (variant === 'escaped') path = escaped(path);
      const body = BODIES[route];
      const res = await t.request(path, {
        method,
        headers: {
          ...(await sessionFor(t, role)),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      await res.body?.cancel();

      if (rank(role) >= rank(min)) {
        // Reached the handler: not refused, not lost on the way (404), no crash.
        expect(
          [401, 403, 404],
          `${route} as ${role} should be allowed, got ${res.status}`
        ).not.toContain(res.status);
        expect(res.status).toBeLessThan(500);
      } else {
        expect(res.status, `${route} as ${role} should be refused`).toBe(
          role === 'anonymous' ? 401 : 403
        );
      }
    });
  });
});
