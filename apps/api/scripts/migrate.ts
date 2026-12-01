// Applies the SQL migrations in apps/api/drizzle as the database owner.
//   pnpm exec nx run api:db-migrate      (reads MIGRATION_DATABASE_URL from .env)
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { connect } from '../src/db/client';
import { hostOf, required } from './shared';

const url = required('MIGRATION_DATABASE_URL');
const { db, close } = connect(url, 1);
try {
  await migrate(db as Parameters<typeof migrate>[0], {
    migrationsFolder: new URL('../drizzle', import.meta.url).pathname,
  });
  console.log(`${hostOf(url)}: migrations applied.`);
} finally {
  await close();
}
