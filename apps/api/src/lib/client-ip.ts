import type { Context } from 'hono';

/** What Bun.serve passes to `fetch` as its second argument (Hono's `c.env`). */
interface BunServer {
  requestIP?: (req: Request) => { address: string } | null;
}

/**
 * The client's IP, for limits only (it is hashed before it is stored).
 * With `hops` trusted proxies in front of the API, the client is the address
 * `hops` places from the right of X-Forwarded-For: those entries were added
 * by our proxies; anything further left could have been sent by the client.
 */
export function clientIp(c: Context, hops: number): string {
  if (hops > 0) {
    const chain = (c.req.header('x-forwarded-for') ?? '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const ip = chain[chain.length - hops];
    if (ip) return ip;
  }
  const server = c.env as BunServer | undefined;
  return server?.requestIP?.(c.req.raw)?.address ?? 'unknown';
}
