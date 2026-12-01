/**
 * The route walk: every route the API serves, called as anonymous, viewer,
 * editor and admin, plain and with an escaped letter in the path.
 *
 * The list of routes comes from the app itself (`app.routes`), not from this
 * file: a new route fails here until someone writes down who may call it.
 * The policy below is the "should" column of docs/security.md.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
  'GET /api': 'anonymous',
  'POST /api/auth/login': 'anonymous',
  'POST /api/auth/demo': 'anonymous',
  'POST /api/auth/logout': 'anonymous',
  'GET /api/auth/session': 'anonymous',
  'GET /api/auth/github': 'anonymous',
  'GET /api/auth/callback/github': 'anonymous',
  'GET /api/users': 'viewer',
  'GET /api/users/stats': 'viewer',
  'POST /api/users': 'editor',
  'PUT /api/users/:id': 'editor',
  'DELETE /api/users/:id': 'admin',
  'POST /api/users/reset': 'admin',
  'GET /api/ai/status': 'viewer',
  'POST /api/ai/run': 'viewer',
};

const rank = (r: Role) => ROLES.indexOf(r);
const LOGOUT = 'POST /api/auth/logout';

/** A body each route accepts when the caller is allowed. */
const BODIES: Record<string, unknown> = {
  // Right credentials: a wrong password answers 401 by design.
  'POST /api/auth/login': DEMO_LOGIN,
  'POST /api/auth/demo': { role: 'viewer' },
  'POST /api/users': {
    name: 'Route Walk',
    email: 'route.walk@example.com',
    role: 'user',
    status: 'active',
  },
  'PUT /api/users/:id': { status: 'active' },
  'POST /api/users/reset': {},
  // Not a valid run: an allowed caller gets 400 before any model is called.
  'POST /api/ai/run': {},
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

/** The path with one letter percent-encoded: `/api/users` → `/api/%75sers`. */
const escaped = (path: string) =>
  path.replace(
    /^\/api\/([a-z])/,
    (_, ch: string) => `/api/%${ch.charCodeAt(0).toString(16)}`
  );

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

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
      if (variant === 'escaped' && pattern === '/api') return;
      let path = concrete(method, pattern);
      if (variant === 'escaped') path = escaped(path);
      const body = BODIES[route];
      const res = await t.request(path, {
        method,
        headers: {
          // Logout ends the session it is sent with: never the shared one.
          ...(await sessionFor(t, role, { fresh: route === LOGOUT })),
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
