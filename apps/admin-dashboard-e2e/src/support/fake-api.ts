import { test as base, type Page, type Route } from '@playwright/test';

/**
 * `User` from `libs/models` (copied: the e2e tsconfig's `rootDir` keeps library
 * sources out of this project).
 */
export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user' | 'guest';
  status: 'active' | 'inactive';
}

/** Where the development build sends its API calls (`environments/environment.development.ts`). */
export const API_ORIGIN = 'http://localhost:3100';

/** The demo accounts the "Login as Admin/User" buttons use. */
const ACCOUNTS = [
  {
    id: 'admin-1',
    name: 'Demo Admin',
    email: 'admin@example.com',
    password: 'admin123',
    role: 'admin',
    status: 'active',
  },
  {
    id: 'user-1',
    name: 'Demo User',
    email: 'user@example.com',
    password: 'user123',
    role: 'user',
    status: 'active',
  },
] as const;

/** Twelve users with distinct names, deliberately not in alphabetical order. */
export function seedUsers(): User[] {
  const rows: [string, User['role'], User['status']][] = [
    ['Grace Hopper', 'admin', 'active'],
    ['Alan Turing', 'user', 'active'],
    ['Margaret Hamilton', 'user', 'inactive'],
    ['Ada Lovelace', 'admin', 'active'],
    ['Linus Torvalds', 'user', 'active'],
    ['Barbara Liskov', 'guest', 'active'],
    ['Dennis Ritchie', 'user', 'inactive'],
    ['Katherine Johnson', 'user', 'active'],
    ['Ken Thompson', 'guest', 'inactive'],
    ['Frances Allen', 'user', 'active'],
    ['Edsger Dijkstra', 'admin', 'active'],
    ['Hedy Lamarr', 'user', 'active'],
  ];
  return rows.map(([name, role, status], i) => ({
    id: `u${i + 1}`,
    name,
    email: `${name.split(' ')[0].toLowerCase()}@example.com`,
    role,
    status,
  }));
}

/** An unsigned JWT-shaped token (`header.payload.signature`) that `AuthService.decodeUserFromToken` reads. */
export function fakeToken(user: User): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64');
  const now = Math.floor(Date.now() / 1000);
  const { id, name, email, role, status } = user;
  return [
    encode({ alg: 'none', typ: 'JWT' }),
    encode({ id, name, email, role, status, iat: now, exp: now + 3600 }),
    'fake-signature',
  ].join('.');
}

export type ApiRequest = { method: string; path: string; body: unknown };

/**
 * The users and auth API, in memory, answered from `page.route` in the browser.
 * One instance per test: every test starts from the same twelve users.
 * Response shapes follow `apps/api/src/routes` (the interceptor only rejects a body
 * with a string `message` and a `code` of -1 or above 0).
 */
export class FakeApi {
  users: User[] = seedUsers();
  /** Every API call the app made, in order. */
  readonly requests: ApiRequest[] = [];

  /**
   * Answers every request that leaves the app's origin: the API from memory, anything
   * else 404, so nothing reaches the network. Matched on origin, not path: the page
   * `/users` and the API `/users` share a path.
   */
  async install(page: Page, appOrigin: string): Promise<void> {
    await page.route(
      url => url.origin !== appOrigin,
      route => this.handle(route)
    );
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();

    if (url.origin !== API_ORIGIN) {
      return route.fulfill({ status: 404, body: 'Not found (e2e fake API)' });
    }
    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    }

    const body = parseBody(request.postData());
    this.requests.push({ method, path: url.pathname, body });

    const [status, json] = this.respond(method, url, body);
    return route.fulfill({
      status,
      headers: CORS_HEADERS,
      contentType: 'application/json',
      body: JSON.stringify(json),
    });
  }

  private respond(method: string, url: URL, body: unknown): [number, unknown] {
    const path = url.pathname.replace(/\/+$/, '');
    const userId = /^\/users\/([^/]+)$/.exec(path)?.[1];

    if (method === 'POST' && path === '/auth/login') {
      const { email, password } = (body ?? {}) as Record<string, unknown>;
      const account = ACCOUNTS.find(
        a => a.email === email && a.password === password
      );
      return account
        ? [200, { token: fakeToken(account) }]
        : [401, { error: 'Invalid credentials' }];
    }

    if (method === 'GET' && path === '/users') {
      const page = Number(url.searchParams.get('page') ?? '1');
      const size = Number(url.searchParams.get('size') ?? '5');
      if (!(page >= 1 && size >= 1)) {
        return [400, { error: 'Invalid pagination parameters' }];
      }
      const totalItems = this.users.length;
      const totalPages = Math.ceil(totalItems / size);
      if (page > totalPages) return [404, { error: 'Page out of range' }];
      return [
        200,
        {
          data: this.users.slice((page - 1) * size, page * size),
          meta: { totalItems, totalPages, currentPage: page, pageSize: size },
          message: null,
          code: null,
        },
      ];
    }

    if (method === 'GET' && path === '/users/stats') {
      const stats: Record<string, number> = {};
      for (const user of this.users) {
        stats[user.role] = (stats[user.role] ?? 0) + 1;
      }
      return [200, stats];
    }

    if (method === 'POST' && path === '/users/reset') {
      this.users = seedUsers();
      return [200, { reset: true, users: this.users }];
    }

    if (method === 'POST' && path === '/users') {
      const user = { id: crypto.randomUUID(), ...(body as object) } as User;
      this.users.unshift(user);
      return [201, user];
    }

    if (userId && (method === 'PUT' || method === 'DELETE')) {
      const index = this.users.findIndex(u => u.id === userId);
      if (index === -1) return [404, { error: 'User not found' }];
      if (method === 'DELETE') {
        this.users.splice(index, 1);
        return [200, { deleted: true }];
      }
      this.users[index] = { ...this.users[index], ...(body as object) };
      return [200, this.users[index]];
    }

    return [404, { error: `No fake for ${method} ${path}` }];
  }
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
};

function parseBody(raw: string | null): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * `test` with a fresh fake API for every test (installed automatically, before the
 * page loads): `test('...', async ({ page, api }) => ...)`.
 */
export const test = base.extend<{ api: FakeApi }>({
  api: [
    async ({ page, baseURL }, use) => {
      const api = new FakeApi();
      await api.install(page, new URL(baseURL ?? 'http://localhost').origin);
      await use(api);
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
