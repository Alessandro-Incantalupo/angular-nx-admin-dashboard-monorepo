import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth/minimal';
import type { Db } from './db/client';
import * as schema from './db/schema';

export interface AuthOptions {
  db: Db;
  secret: string;
  /** The front end's origin: the browser reaches the API through it (`/api`). */
  baseURL: string;
  trustedOrigins: string[];
  /** Only the seed script creates email accounts; the app offers no sign-up. */
  allowSignUp?: boolean;
  /** "Sign in with GitHub": unset, the provider isn't configured. */
  github?: { clientId: string; clientSecret: string };
}

/**
 * Better Auth, used as a library: routes/auth.ts calls `auth.api.*` and its
 * HTTP handler is not mounted, so none of its endpoints (sign-up, password
 * reset...) can be reached from outside. Each way in is one of our routes,
 * with our throttle in front of it.
 */
export function createAuth(o: AuthOptions) {
  // Secure cookies whenever the site is served over HTTPS. Plain
  // http://localhost in development gets the same cookie without `Secure`.
  const secure = o.baseURL.startsWith('https://');
  return betterAuth({
    appName: 'Admin Dashboard',
    baseURL: o.baseURL,
    secret: o.secret,
    trustedOrigins: o.trustedOrigins,
    database: drizzleAdapter(o.db, { provider: 'pg', schema }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: !o.allowSignUp,
      autoSignIn: false,
      // NIST SP 800-63B-4: 15 or more while the password is the only factor.
      minPasswordLength: 15,
      maxPasswordLength: 128,
    },
    // A GitHub sign-in creates a new account (a viewer: the column's default)
    // and never joins an existing one, even with the same verified email: a
    // GitHub account must not become one of the demo editor or admin accounts.
    socialProviders: o.github ? { github: o.github } : {},
    account: { accountLinking: { enabled: false } },
    // A failed GitHub callback (bad state, refused consent) lands on the
    // dashboard's sign-in page with `?error=`; Better Auth's own error page
    // is not served.
    onAPIError: { errorURL: '/auth/sign-in' },
    user: {
      additionalFields: {
        // `input: false`: no request can set these, only our own code.
        role: { type: 'string', input: false, defaultValue: 'viewer' },
        demo: { type: 'boolean', input: false, defaultValue: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 8, // absolute: a working day
      updateAge: 60 * 60, // slide the expiry at most once an hour
      // No cookie cache: a session ended on the server stops working at once.
      cookieCache: { enabled: false },
    },
    advanced: {
      useSecureCookies: secure,
      defaultCookieAttributes: {
        httpOnly: true,
        secure,
        sameSite: 'lax',
        path: '/',
      },
      // The throttle in lib/throttle.ts keys on a hash of the IP instead.
      ipAddress: { disableIpTracking: true },
    },
    // Better Auth's limiter only covers its own HTTP routes, which aren't
    // mounted, and counts in memory: lib/throttle.ts does the counting.
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    logger: { level: 'error' },
  });
}

export type Auth = ReturnType<typeof createAuth>;
