/**
 * The Cloudflare Worker in front of the dashboard. It serves the Angular
 * build (the assets binding) and forwards `/api/*` to the API on
 * DigitalOcean, so the browser sees one origin: the session cookie is
 * first-party and the API needs no CORS.
 *
 * wrangler.jsonc runs this script only for `/api/*`; every other path goes
 * straight to the assets. Local check: docs/proof-review.md, step 1.
 */

interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  /** The API's own origin, e.g. https://example.ondigitalocean.app */
  API_ORIGIN: string;
}

/** Headers the client must not choose: we set them, or the platform does. */
const DROP = ['host', 'x-forwarded-for', 'x-forwarded-host', 'x-real-ip'];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    const headers = new Headers(request.headers);
    for (const name of DROP) headers.delete(name);
    // The API's login throttle counts per client IP from the right of
    // X-Forwarded-For (TRUSTED_PROXY_HOPS). Start the chain clean, with the
    // address Cloudflare saw, so nothing the client sent can sit in it.
    const ip = request.headers.get('cf-connecting-ip');
    if (ip) headers.set('x-forwarded-for', ip);
    headers.set('x-forwarded-host', url.host);
    headers.set('x-forwarded-proto', url.protocol.replace(':', ''));

    const target = new URL(url.pathname + url.search, env.API_ORIGIN);
    return fetch(target, {
      method: request.method,
      headers,
      body: request.body,
      // A redirect (GitHub sign-in) goes back to the browser as it is.
      redirect: 'manual',
    });
  },
};
