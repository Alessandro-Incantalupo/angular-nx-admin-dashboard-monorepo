import { ACCOUNT_ROLES } from '@admin-dashboard-nx-monorepo/models';
import { APIError } from 'better-auth/api';
import type { Context } from 'hono';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Auth } from '../auth';
import type { Env } from '../env';
import type { AppEnv } from '../lib/access';
import { clientIp } from '../lib/client-ip';
import { problem } from '../lib/problem';
import {
  EMAIL_LIMIT,
  IP_LIMIT,
  type Throttle,
  WINDOW_MINUTES,
} from '../lib/throttle';
import { validate } from '../lib/validate';

/**
 * The one answer for an unknown email, a wrong password and a blocked
 * account: same status, same body, so the answer says nothing about which
 * emails have an account.
 */
export const WRONG_LOGIN = 'Wrong email or password.';

/** "Sign in as" calls per IP in the window: it creates a session each time. */
export const DEMO_IP_LIMIT = 30;

/** "Sign in with GitHub" starts per IP in the window: each stores a state row. */
export const GITHUB_IP_LIMIT = 30;

/** The dashboard's sign-in page, on the front end's origin. */
const SIGN_IN_PAGE = '/auth/sign-in';
/** Where Better Auth's handler answers GitHub (its default base path). */
const GITHUB_CALLBACK = '/api/auth/callback/github';

/** The three shared demo accounts the seed creates. */
export const DEMO_EMAILS = {
  viewer: 'viewer@example.com',
  editor: 'editor@example.com',
  admin: 'admin@example.com',
} as const;

const loginSchema = z.object({
  email: z.email().max(254),
  // No trim, no case change: compared exactly as typed.
  password: z.string().min(1).max(128),
});

const demoSchema = z.object({ role: z.enum(ACCOUNT_ROLES) });

/** Copies Better Auth's Set-Cookie headers onto our response. */
function forwardCookies(from: Headers, c: Context) {
  for (const cookie of from.getSetCookie()) {
    c.header('Set-Cookie', cookie, { append: true });
  }
}

const isStatus = (err: unknown, ...codes: number[]) =>
  err instanceof APIError && codes.includes(err.statusCode);

export function authRoutes(deps: { auth: Auth; throttle: Throttle; env: Env }) {
  const { auth, throttle, env } = deps;
  const githubOn = Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
  /** Back to the sign-in page, which says GitHub sign-in didn't work. */
  const githubFailed = (c: Context, reason: string) =>
    c.redirect(`${SIGN_IN_PAGE}?error=${reason}`, 302);

  /** Signs in with Better Auth and answers with the account, cookie set. */
  async function signIn(c: Context<AppEnv>, email: string, password: string) {
    const { headers, response } = await auth.api.signInEmail({
      body: { email, password },
      headers: c.req.raw.headers,
      returnHeaders: true,
    });
    forwardCookies(headers, c);
    const u = response.user as typeof response.user & {
      role: string;
      demo: boolean;
    };
    return c.json({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      demo: u.demo,
    });
  }

  return (
    new Hono<AppEnv>()
      .post('/login', validate('json', loginSchema), async c => {
        const { email, password } = c.req.valid('json');
        const emailKey = throttle.key('email', email);
        const ipKey = throttle.key('ip', clientIp(c, env.TRUSTED_PROXY_HOPS));
        // Take both slots before the password is checked (see throttle.ts).
        const [emailOk, ipOk] = await Promise.all([
          throttle.take(emailKey, EMAIL_LIMIT),
          throttle.take(ipKey, IP_LIMIT),
        ]);
        if (!emailOk || !ipOk) {
          // Hash anyway, so a blocked answer takes about as long as a wrong one.
          await (await auth.$context).password.hash(password);
          return problem(c, 401, { title: WRONG_LOGIN });
        }
        try {
          const res = await signIn(c, email, password);
          await Promise.all([
            throttle.giveBack(emailKey),
            throttle.giveBack(ipKey),
          ]);
          return res;
        } catch (err) {
          // Unknown email and wrong password: the same answer as blocked.
          if (isStatus(err, 401)) {
            return problem(c, 401, { title: WRONG_LOGIN });
          }
          throw err;
        }
      })

      // "Sign in as": one of the demo accounts, with the password only the
      // server knows. No guessing is possible, so no per-account limit; the
      // IP limit keeps anyone from filling the session table.
      .post('/demo', validate('json', demoSchema), async c => {
        if (!env.DEMO_PASSWORD) return problem(c, 404);
        const ipKey = throttle.key(
          'demo-ip',
          clientIp(c, env.TRUSTED_PROXY_HOPS)
        );
        if (!(await throttle.take(ipKey, DEMO_IP_LIMIT))) {
          return problem(
            c,
            429,
            {
              detail: `Too many sign-ins. Try again in ${WINDOW_MINUTES} minutes.`,
            },
            { 'Retry-After': String(WINDOW_MINUTES * 60) }
          );
        }
        const { role } = c.req.valid('json');
        return signIn(c, DEMO_EMAILS[role], env.DEMO_PASSWORD);
      })

      .post('/logout', async c => {
        try {
          const { headers } = await auth.api.signOut({
            headers: c.req.raw.headers,
            returnHeaders: true,
          });
          forwardCookies(headers, c);
        } catch {
          // No session: nothing to end.
        }
        return c.body(null, 204);
      })

      // The signed-in account, or null. Public: the front end asks on start.
      .get('/session', c => c.json(c.get('user')))

      // "Sign in with GitHub" (a link, so a GET): sends the browser to GitHub's
      // consent page. A new account is a viewer (auth.ts). Without a GitHub
      // app configured, back to the sign-in page with an error.
      .get('/github', async c => {
        if (!githubOn) return githubFailed(c, 'github_unavailable');
        const ipKey = throttle.key(
          'github-ip',
          clientIp(c, env.TRUSTED_PROXY_HOPS)
        );
        if (!(await throttle.take(ipKey, GITHUB_IP_LIMIT))) {
          return githubFailed(c, 'too_many_attempts');
        }
        const { headers, response } = await auth.api.signInSocial({
          body: {
            provider: 'github',
            callbackURL: '/',
            errorCallbackURL: SIGN_IN_PAGE,
          },
          headers: c.req.raw.headers,
          returnHeaders: true,
        });
        if (!response.url) return githubFailed(c, 'github_unavailable');
        forwardCookies(headers, c);
        return c.redirect(response.url, 302);
      })

      // GitHub sends the browser back here. Better Auth's own handler checks
      // the state and the code, creates the session and redirects; it is
      // reached on this one path only. The request is rebuilt on the plain
      // path, whatever spelling reached this route.
      .get('/callback/github', c => {
        if (!githubOn) return githubFailed(c, 'github_unavailable');
        const url = new URL(c.req.url);
        url.pathname = GITHUB_CALLBACK;
        return auth.handler(new Request(url.toString(), c.req.raw));
      })
  );
}
