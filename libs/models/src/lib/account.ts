/**
 * Sign-in accounts: the people who use the dashboard. Not the same thing as
 * `User`, the made-up records the dashboard manages.
 */
export const ACCOUNT_ROLES = ['viewer', 'editor', 'admin'] as const;

/** viewer reads; editor also creates and updates; admin also deletes and resets. */
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

/** The signed-in account, as `GET /api/auth/session` returns it. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: AccountRole;
  /** One of the three shared demo accounts behind "Sign in as". */
  demo: boolean;
}
