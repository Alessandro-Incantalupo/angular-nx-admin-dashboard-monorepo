import type { SessionUser } from '@admin-dashboard-nx-monorepo/models';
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
