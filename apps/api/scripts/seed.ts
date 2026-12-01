// Creates the three demo accounts behind "Sign in as", or puts them back.
//   pnpm exec nx run api:db-seed      (reads the variables from .env)
// Runs as the owner. Safe to repeat: it recreates the accounts with
// DEMO_PASSWORD and ends their sessions.
import { connect } from '../src/db/client';
import { seedDemoAccounts } from '../src/db/seed';
import { hostOf, required } from './shared';

const url = required('MIGRATION_DATABASE_URL');
const secret = required('BETTER_AUTH_SECRET');
const origin = required('FRONTEND_ORIGIN').split(',')[0].trim();
const password = required('DEMO_PASSWORD');
if (password.length < 15) {
  console.error('DEMO_PASSWORD needs 15 characters or more.');
  process.exit(1);
}

const { db, close } = connect(url, 1);
try {
  const emails = await seedDemoAccounts(db, {
    secret,
    baseURL: origin,
    password,
  });
  console.log(`${hostOf(url)}: demo accounts ready: ${emails.join(', ')}.`);
} finally {
  await close();
}
