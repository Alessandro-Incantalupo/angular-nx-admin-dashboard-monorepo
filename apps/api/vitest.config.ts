import { defineConfig } from 'vitest/config';

const lib = (path: string) =>
  new URL(`../../libs/${path}`, import.meta.url).pathname;

export default defineConfig({
  resolve: {
    // The libraries the API imports, as tsconfig.base.json maps them.
    alias: {
      '@admin-dashboard-nx-monorepo/models': lib('models/src/index.ts'),
      '@admin-dashboard-nx-monorepo/assistant-contract': lib(
        'assistant-contract/src/index.ts'
      ),
      '@models': lib('models/src/index.ts'),
      '@app-info': lib('app-info/src/index.ts'),
    },
  },
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/api',
  test: {
    name: 'api',
    watch: false,
    environment: 'node',
    include: ['test/**/*.test.ts'],
    reporters: ['default'],
  },
});
