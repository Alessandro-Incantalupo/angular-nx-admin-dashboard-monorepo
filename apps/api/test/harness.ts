/**
 * Builds the API for a test and signs in as each role.
 *
 * Today (step 0) the API has no sessions: the JWT from /auth/login is never
 * checked, so every caller is anonymous to the server. `sessionFor` returns
 * no credentials until step 2 adds the demo accounts.
 */
import type { Hono } from 'hono';

export const ROLES = ['anonymous', 'viewer', 'editor', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** Credentials that sign in (today: the hard-coded admin in routes/auth.ts). */
export const DEMO_LOGIN = { email: 'admin@example.com', password: 'admin123' };

export interface TestApp {
  request: (path: string, init?: RequestInit) => Promise<Response>;
  /** Every `METHOD /path` the app serves, middleware left out. */
  routes: () => string[];
}

export async function createTestApp(): Promise<TestApp> {
  // Mount the assistant's routes too, so the walk covers them.
  process.env['AI_PROVIDER'] = 'ollama';
  process.env['JWT_SECRET'] ??= 'test-only-secret';
  const app: Hono = (await import('../src/index')).default;
  return {
    request: (path, init) => Promise.resolve(app.request(path, init)),
    routes: () => routesOf(app),
  };
}

export function routesOf(app: Hono): string[] {
  return [
    ...new Set(
      app.routes
        .filter(r => r.method !== 'ALL')
        .map(r => `${r.method} ${r.path.replace(/(.)\/$/, '$1')}`)
    ),
  ];
}

export async function sessionFor(
  _t: TestApp,
  _role: Role
): Promise<Record<string, string>> {
  return {};
}
