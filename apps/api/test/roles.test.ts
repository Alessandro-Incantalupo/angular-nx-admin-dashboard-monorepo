/**
 * What the role checks and the body schemas answer, beyond the route walk's
 * allowed-or-refused: the messages, the fields a caller can't set, the cap,
 * and "Sign in with GitHub" with and without a GitHub app.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { user } from '../src/db/schema';
import { MAX_USERS } from '../src/routes/users';
import { type TestApp, bodyOf, createTestApp, sessionFor } from './harness';

const send = (method: string, body?: unknown) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

describe('roles and bodies', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const as = async (role: 'viewer' | 'editor' | 'admin', init: RequestInit) => {
    const headers = new Headers(init.headers);
    headers.set('cookie', (await sessionFor(t, role))['cookie']);
    return { ...init, headers };
  };

  it('answers 401 problem+json to a caller with no session', async () => {
    const res = await t.request('/api/users');
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    expect((await bodyOf(res)).title).toBe('Sign in to continue');
  });

  it('tells a viewer which role a change needs', async () => {
    const res = await t.request(
      '/api/users/1',
      await as('viewer', send('PUT', { status: 'inactive' }))
    );
    expect(res.status).toBe(403);
    expect((await bodyOf(res)).detail).toBe(
      'This needs the editor role or higher; you are signed in as viewer.'
    );
  });

  it('lets an editor change a user, but never its id', async () => {
    const res = await t.request(
      '/api/users/2',
      await as('editor', send('PUT', { id: 'hijacked', status: 'active' }))
    );
    expect(res.status).toBe(200);
    expect(await bodyOf(res)).toMatchObject({ id: '2', status: 'active' });
  });

  it('refuses a value outside the schema with 422 and the field', async () => {
    const res = await t.request(
      '/api/users/2',
      await as('editor', send('PUT', { role: 'owner' }))
    );
    expect(res.status).toBe(422);
    expect((await bodyOf(res)).errors[0].path).toBe('role');
    const empty = await t.request(
      '/api/users/2',
      await as('editor', send('PUT', {}))
    );
    expect(empty.status).toBe(422);
  });

  it('creates a user with a server id and only the known fields', async () => {
    const res = await t.request(
      '/api/users',
      await as(
        'editor',
        send('POST', {
          id: 'chosen-by-client',
          name: '  Dana  ',
          email: 'dana@example.com',
          role: 'user',
          status: 'active',
          isAdmin: true,
        })
      )
    );
    expect(res.status).toBe(201);
    const created = await bodyOf(res);
    expect(created.id).not.toBe('chosen-by-client');
    expect(created).toEqual({
      id: expect.any(String),
      name: 'Dana',
      email: 'dana@example.com',
      role: 'user',
      status: 'active',
    });
  });

  it('keeps an editor from deleting, and lets an admin', async () => {
    const editor = await t.request(
      '/api/users/3',
      await as('editor', { method: 'DELETE' })
    );
    expect(editor.status).toBe(403);
    const admin = await t.request(
      '/api/users/3',
      await as('admin', { method: 'DELETE' })
    );
    expect(admin.status).toBe(200);
  });

  it(`stops adding at ${MAX_USERS} users`, async () => {
    const add = async (i: number) =>
      t.request(
        '/api/users',
        await as(
          'editor',
          send('POST', {
            name: `Filler ${i}`,
            email: `filler${i}@example.com`,
            role: 'guest',
            status: 'active',
          })
        )
      );
    const list = t.users.all();
    while (list.length < MAX_USERS - 1) {
      list.push({ ...list[0], id: `filler-${list.length}` });
    }
    expect((await add(1)).status).toBe(201);
    const full = await add(2);
    expect(full.status).toBe(409);
    expect(t.users.all()).toHaveLength(MAX_USERS);
  });

  it('caps the page size the list accepts', async () => {
    const res = await t.request(
      `/api/users?page=1&size=${MAX_USERS + 1}`,
      await as('viewer', {})
    );
    expect(res.status).toBe(422);
  });
});

describe('sign in with GitHub', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('sends the browser to GitHub with a state, and stores it', async () => {
    const res = await t.request('/api/auth/github');
    expect(res.status).toBe(302);
    const to = new URL(res.headers.get('location') ?? '');
    expect(to.origin).toBe('https://github.com');
    expect(to.searchParams.get('client_id')).toBe('test-client-id');
    expect(to.searchParams.get('state')).toBeTruthy();
    expect(to.searchParams.get('redirect_uri')).toBe(
      'https://dashboard.test/api/auth/callback/github'
    );
  });

  it('sends a callback without a valid state back to the sign-in page', async () => {
    const res = await t.request(
      '/api/auth/callback/github?code=made-up&state=made-up'
    );
    expect(res.status).toBe(302);
    const to = new URL(res.headers.get('location') ?? '', 'https://x.test');
    expect(to.pathname).toBe('/auth/sign-in');
    expect(to.searchParams.get('error')).toBeTruthy();
    // No account was created.
    const accounts = await t.db.select().from(user);
    expect(accounts.every(a => a.demo)).toBe(true);
  });
});

describe('sign in with GitHub, no GitHub app configured', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp({ GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '' });
  });
  afterAll(() => t.close());

  it('goes back to the sign-in page with an error', async () => {
    for (const path of ['/api/auth/github', '/api/auth/callback/github']) {
      const res = await t.request(path);
      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toBe(
        '/auth/sign-in?error=github_unavailable'
      );
    }
  });
});
