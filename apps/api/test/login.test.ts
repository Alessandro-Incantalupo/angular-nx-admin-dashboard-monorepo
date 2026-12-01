import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loginAttempt } from '../src/db/schema';
import { DEMO_EMAILS, WRONG_LOGIN } from '../src/routes/auth';
import { EMAIL_LIMIT, IP_LIMIT } from '../src/lib/throttle';
import {
  DEMO_PASSWORD,
  type TestApp,
  bodyOf,
  cookiesOf,
  createTestApp,
} from './harness';

const json = (body: unknown) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

describe('login', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const login = (email: string, password: string, ip?: string) =>
    t.request('/api/auth/login', { ...json({ email, password }), ip });

  it('sets an HttpOnly, Secure, SameSite=Lax session cookie and no token in the body', async () => {
    const res = await login(DEMO_EMAILS.editor, DEMO_PASSWORD);
    expect(res.status).toBe(200);
    const cookie =
      res.headers.getSetCookie().find(c => c.includes('session_token')) ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).not.toMatch(/Domain=/i);
    const body = await bodyOf(res);
    expect(body).toEqual({
      id: expect.any(String),
      name: 'Demo Editor',
      email: DEMO_EMAILS.editor,
      role: 'editor',
      demo: true,
    });
    expect(JSON.stringify(body)).not.toMatch(/token/i);
  });

  it('gives one answer for an unknown email and a wrong password', async () => {
    const unknown = await login('nobody@example.com', 'whatever-password');
    const wrong = await login(DEMO_EMAILS.admin, 'not-the-password');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    const body = await bodyOf(unknown);
    expect(body.title).toBe(WRONG_LOGIN);
    expect(await bodyOf(wrong)).toEqual(body);
  });

  it('does not count a right password', async () => {
    const email = DEMO_EMAILS.admin;
    for (let i = 0; i < EMAIL_LIMIT - 2; i++) {
      expect((await login(email, `wrong-${i}`)).status).toBe(401);
    }
    // One wrong was spent in the test above: EMAIL_LIMIT - 1 failures so far.
    for (let i = 0; i < 3; i++) {
      expect((await login(email, DEMO_PASSWORD)).status).toBe(200);
    }
  });

  it('logs out: the cookie stops working', async () => {
    const cookie = cookiesOf(await login(DEMO_EMAILS.viewer, DEMO_PASSWORD));
    const before = await t.request('/api/auth/session', {
      headers: { cookie },
    });
    expect((await bodyOf(before))?.email).toBe(DEMO_EMAILS.viewer);

    const out = await t.request('/api/auth/logout', {
      method: 'POST',
      headers: { cookie },
    });
    expect(out.status).toBe(204);
    // The browser is told to drop the cookie...
    expect(out.headers.getSetCookie().join()).toMatch(/Max-Age=0/i);
    // ...and the server has ended the session, in case it doesn't.
    const after = await t.request('/api/auth/session', { headers: { cookie } });
    expect(await bodyOf(after)).toBeNull();
  });

  it('signs in as each demo account without a password from the browser', async () => {
    for (const role of ['viewer', 'editor', 'admin'] as const) {
      const res = await t.request('/api/auth/demo', json({ role }));
      expect(res.status).toBe(200);
      expect((await bodyOf(res)).role).toBe(role);
    }
    const bad = await t.request('/api/auth/demo', json({ role: 'owner' }));
    expect(bad.status).toBe(422);
  });

  it('refuses a login posted from another site', async () => {
    const res = await t.request('/api/auth/login', {
      ...json({ email: DEMO_EMAILS.viewer, password: DEMO_PASSWORD }),
      headers: {
        'Content-Type': 'application/json',
        origin: 'https://evil.example',
      },
    });
    expect(res.status).toBe(403);
  });

  it('stores hashes in the throttle table, never an email or an IP', async () => {
    const rows = await t.db.select().from(loginAttempt);
    expect(rows.length).toBeGreaterThan(0);
    for (const { key } of rows) {
      expect(key).not.toContain('@');
      expect(key).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
    }
  });
});

describe('login throttle under parallel requests', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it(`checks only ${EMAIL_LIMIT} of 30 wrong passwords sent at once for one email`, async () => {
    const checks = vi.spyOn(t.auth.api, 'signInEmail');
    const email = DEMO_EMAILS.editor;

    const answers = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        t.request('/api/auth/login', {
          ...json({ email, password: `wrong-guess-${i}` }),
          ip: `203.0.113.${i + 1}`, // from 30 addresses: the email limit decides
        })
      )
    );

    expect(answers.map(r => r.status)).toEqual(Array(30).fill(401));
    expect(checks).toHaveBeenCalledTimes(EMAIL_LIMIT);

    // Blocked now, even with the right password, from a new address...
    const right = await t.request('/api/auth/login', {
      ...json({ email, password: DEMO_PASSWORD }),
      ip: '203.0.113.200',
    });
    expect(right.status).toBe(401);
    expect((await bodyOf(right)).title).toBe(WRONG_LOGIN);
    // ...while another account is not.
    const other = await t.request('/api/auth/login', {
      ...json({ email: DEMO_EMAILS.viewer, password: DEMO_PASSWORD }),
      ip: '203.0.113.201',
    });
    expect(other.status).toBe(200);
    checks.mockRestore();
  });

  it(`checks only ${IP_LIMIT} wrong passwords sent at once from one address, across emails`, async () => {
    const checks = vi.spyOn(t.auth.api, 'signInEmail');
    const ip = '192.0.2.50';

    const answers = await Promise.all(
      Array.from({ length: IP_LIMIT + 10 }, (_, i) =>
        t.request('/api/auth/login', {
          ...json({ email: `person${i}@example.com`, password: 'wrong-guess' }),
          ip,
        })
      )
    );

    expect(new Set(answers.map(r => r.status))).toEqual(new Set([401]));
    expect(checks).toHaveBeenCalledTimes(IP_LIMIT);
    checks.mockRestore();
  });
});
