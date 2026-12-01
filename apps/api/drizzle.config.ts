import { defineConfig } from 'drizzle-kit';

// `generate` only reads the schema and writes SQL to ./drizzle. The SQL is
// applied by scripts/migrate.ts as the owner role; never `drizzle-kit push`.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
