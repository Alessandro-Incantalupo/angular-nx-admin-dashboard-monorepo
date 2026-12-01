import { z } from 'zod';

/** An empty value counts as unset, as `KEY=` in a .env file means. */
const unsetIfEmpty = <T extends z.ZodType>(schema: T) =>
  z.preprocess(v => (v === '' ? undefined : v), schema.optional());
const optional = unsetIfEmpty(z.string());

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().default(3100),
  /** The app's own role: reads and writes rows, can't change tables. */
  DATABASE_URL: z.url(),
  /** Signs session cookies and keys the login throttle's hashes. 32+ characters. */
  BETTER_AUTH_SECRET: z.string().min(32),
  /**
   * Where the Angular app is served. The browser calls the API through that
   * origin (`/api`, proxied), so it is also the cookie's origin. The first one
   * is Better Auth's base URL. Comma-separated for more than one.
   */
  FRONTEND_ORIGIN: z
    .string()
    .transform(v =>
      v
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
    )
    .pipe(z.array(z.url()).min(1)),
  /**
   * How many proxies in front of the API append to X-Forwarded-For (the
   * Worker that forwards /api, the platform's load balancer...). 0 reads the
   * socket.
   */
  TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  /**
   * The password of the three demo accounts (viewer, editor, admin). Set by
   * the seed; the "Sign in as" buttons use it on the server, so the browser
   * never sees it. Unset: "Sign in as" answers 404.
   */
  DEMO_PASSWORD: unsetIfEmpty(z.string().min(15)),
  /** GitHub OAuth app. Unset: "Sign in with GitHub" goes back to the sign-in page with an error. */
  GITHUB_CLIENT_ID: optional,
  GITHUB_CLIENT_SECRET: optional,
  /** `ollama` mounts the assistant's /api/ai routes. */
  AI_PROVIDER: optional,
});

export type Env = z.infer<typeof envSchema>;

/** The GitHub OAuth app, when both halves are set. */
export const githubFrom = (env: Env) =>
  env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
    ? { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET }
    : undefined;

export function readEnv(
  source: Record<string, string | undefined> = process.env
): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    // Names only: values may be secrets.
    const names = parsed.error.issues.map(i => i.path.join('.')).join(', ');
    throw new Error(`Missing or invalid environment variables: ${names}`);
  }
  return parsed.data;
}
