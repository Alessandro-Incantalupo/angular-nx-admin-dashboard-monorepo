import { ACCOUNT_ROLES } from '@admin-dashboard-nx-monorepo/models';
import { eq, inArray } from 'drizzle-orm';
import { createAuth } from '../auth';
import { DEMO_EMAILS } from '../routes/auth';
import type { Db } from './client';
import { loginAttempt, user } from './schema';

/**
 * Creates the three demo accounts (viewer, editor, admin) with the given
 * password, or puts them back as they should be. Safe to run again: the
 * accounts are recreated, so the password is always the one in the env and
 * their sessions end. Clears the login throttle too.
 */
export async function seedDemoAccounts(
  db: Db,
  o: { secret: string; baseURL: string; password: string }
) {
  const auth = createAuth({
    db,
    secret: o.secret,
    baseURL: o.baseURL,
    trustedOrigins: [o.baseURL],
    allowSignUp: true,
  });

  const emails = Object.values(DEMO_EMAILS);
  // Deleting the user deletes its sessions and password (on delete cascade).
  await db.delete(user).where(inArray(user.email, emails));
  await db.delete(loginAttempt);

  for (const role of ACCOUNT_ROLES) {
    const email = DEMO_EMAILS[role];
    await auth.api.signUpEmail({
      body: {
        name: `Demo ${role[0].toUpperCase()}${role.slice(1)}`,
        email,
        password: o.password,
      },
    });
    await db
      .update(user)
      .set({ role, demo: true, emailVerified: true })
      .where(eq(user.email, email));
  }
  return emails;
}
