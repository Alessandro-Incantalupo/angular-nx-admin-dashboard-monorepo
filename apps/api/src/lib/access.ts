import type {
  AccountRole,
  SessionUser,
} from '@admin-dashboard-nx-monorepo/models';
import { ACCOUNT_ROLES } from '@admin-dashboard-nx-monorepo/models';
import type { MiddlewareHandler } from 'hono';
import type { Auth } from '../auth';
import { problem } from './problem';

/** What the middleware puts on the request context. */
export interface AppEnv {
  Variables: {
    /** The signed-in account, or null. Set by `session()` on every request. */
    user: SessionUser | null;
  };
}

const READ = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Reads the session cookie on every request and puts the account (or null)
 * on the context. It refuses nothing: each route says who may call it.
 */
export function session(auth: Auth): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set('user', null);
    if (c.req.header('cookie')) {
      const found = await auth.api.getSession({ headers: c.req.raw.headers });
      if (found) {
        const u = found.user as typeof found.user & {
          role?: string;
          demo?: boolean;
        };
        c.set('user', {
          id: u.id,
          name: u.name,
          email: u.email,
          // Anything unexpected in the column counts as the lowest role.
          role: ACCOUNT_ROLES.find(r => r === u.role) ?? 'viewer',
          demo: u.demo === true,
        });
      }
    }
    return next();
  };
}

/**
 * Cookie-authenticated writes must come from our own front end. SameSite=Lax
 * already keeps the cookie off cross-site POSTs; this is the second lock.
 */
export function sameOriginWrites(allowed: string[]): MiddlewareHandler {
  return async (c, next) => {
    if (READ.has(c.req.method)) return next();
    const origin = c.req.header('origin');
    if (!origin || !allowed.includes(origin)) {
      return problem(c, 403, {
        detail: 'This request did not come from the dashboard.',
      });
    }
    return next();
  };
}

/**
 * Who may call a route, at least. Put it on the route itself, before the
 * handler (`.get('/', requireRole('viewer'), handler)`): it then runs for
 * whatever spelling of the path reached that handler, escaped letters
 * included. No session answers 401; a role that is too low answers 403.
 * The policy for every route is in docs/security.md and the route walk.
 */
export function requireRole(min: AccountRole): MiddlewareHandler<AppEnv> {
  const needed = ACCOUNT_ROLES.indexOf(min);
  return async (c, next) => {
    const user = c.get('user');
    if (!user) return problem(c, 401);
    if (ACCOUNT_ROLES.indexOf(user.role) < needed) {
      return problem(c, 403, {
        detail: `This needs the ${min} role or higher; you are signed in as ${user.role}.`,
      });
    }
    return next();
  };
}
