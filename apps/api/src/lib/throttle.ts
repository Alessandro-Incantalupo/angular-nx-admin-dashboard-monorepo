import { createHmac } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { loginAttempt } from '../db/schema';

/** The window every limit counts in. */
export const WINDOW_MINUTES = 15;
/** Login attempts per email in the window. */
export const EMAIL_LIMIT = 5;
/** Login attempts per client IP in the window, across emails. */
export const IP_LIMIT = 30;

/**
 * Counts login attempts in Postgres, so the limit holds across restarts and
 * instances. Keys are HMACs: the table never holds an email or an IP.
 *
 * A login takes its slot *before* the password is checked, in one statement
 * that both counts and returns the new count. Thirty requests sent at once
 * get the counts 1 to 30, never thirty times "0 so far", so only the first
 * `limit` of them reach the password check. A right password gives its slot
 * back, so only failures add up.
 */
export function createThrottle(db: Db, secret: string) {
  const key = (kind: 'email' | 'ip' | 'demo-ip' | 'github-ip', value: string) =>
    `${kind}:${createHmac('sha256', secret)
      .update(`${kind}:${value.trim().toLowerCase()}`)
      .digest('base64url')
      .slice(0, 32)}`;

  const expired = sql`${loginAttempt.windowStart} < now() - make_interval(mins => ${WINDOW_MINUTES})`;

  /** Counts one attempt for `k` and says whether it is within `limit`. */
  async function take(k: string, limit: number): Promise<boolean> {
    const [row] = await db
      .insert(loginAttempt)
      .values({ key: k, attempts: 1, windowStart: sql`now()` })
      .onConflictDoUpdate({
        target: loginAttempt.key,
        // Both expressions read the row as it was before this update.
        set: {
          attempts: sql`case when ${expired} then 1 else ${loginAttempt.attempts} + 1 end`,
          windowStart: sql`case when ${expired} then now() else ${loginAttempt.windowStart} end`,
        },
      })
      .returning({ attempts: loginAttempt.attempts });
    return (row?.attempts ?? Infinity) <= limit;
  }

  /** Hands an attempt back: a right password doesn't count against anyone. */
  async function giveBack(k: string): Promise<void> {
    await db
      .update(loginAttempt)
      .set({ attempts: sql`greatest(${loginAttempt.attempts} - 1, 0)` })
      .where(eq(loginAttempt.key, k));
  }

  return { key, take, giveBack };
}

export type Throttle = ReturnType<typeof createThrottle>;
