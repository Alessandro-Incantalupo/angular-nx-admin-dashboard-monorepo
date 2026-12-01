// The API is on the same origin, under /api: the dev server proxies it
// (proxy.conf.json), the Worker forwards it in production (step 1).
export const environment = {
  mode: 'development',
  baseUrl: '/api',
};
