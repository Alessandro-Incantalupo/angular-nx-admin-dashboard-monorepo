# Security

Who may call what on the API, and the test that proves it.

## Routes: who may call them today, and who should

Roles, lowest to highest: **anonymous** (no session), **viewer** (reads), **editor** (also creates and updates), **admin** (also deletes and resets the demo data). Each role can do everything the roles below it can.

Every route is under `/api`: the browser calls it on the front end's own origin (the Cloudflare Worker forwards `/api/*` to the API; locally the Angular dev server's proxy does), so the session cookie is first-party and the API sends no CORS headers.

| Route                   | `main` at `640ac7a`                     | This branch | Should | Why                                               |
| ----------------------- | --------------------------------------- | ----------- | ------ | ------------------------------------------------- |
| `GET /api`              | anyone                                  | anyone      | anyone | health check for the platform                     |
| `POST /api/auth/login`  | anyone                                  | anyone      | anyone | signing in (throttled, see below)                 |
| `POST /api/auth/demo`   | (new)                                   | anyone      | anyone | "Sign in as" one of the three demo accounts       |
| `POST /api/auth/logout` | (new)                                   | anyone      | anyone | ends the caller's own session, if any             |
| `GET /api/auth/session` | (new)                                   | anyone      | anyone | who is signed in (null for nobody)                |
| `GET /api/users`        | anyone                                  | anyone      | viewer | the list of users: personal data, even if made up |
| `GET /api/users/stats`  | anyone                                  | anyone      | viewer | counts per role                                   |
| `POST /api/users`       | anyone                                  | anyone      | editor | creates a user                                    |
| `PUT /api/users/:id`    | anyone                                  | anyone      | editor | changes a user                                    |
| `DELETE /api/users/:id` | anyone                                  | anyone      | admin  | removes a user: can't be undone                   |
| `POST /api/users/reset` | anyone                                  | anyone      | admin  | throws away everyone's changes                    |
| `GET /api/ai/status`    | anyone (only with `AI_PROVIDER=ollama`) | anyone      | viewer | tells the panel whether a live model runs         |
| `POST /api/ai/run`      | anyone (only with `AI_PROVIDER=ollama`) | anyone      | viewer | runs the model: costs GPU time, later money       |

What was wrong on `main` at `640ac7a`, and where it stands on this branch:

- **Nothing is checked.** The JWT check in `apps/api/src/index.ts` is commented out, so every write is open to anyone who can reach the API. _Branch: the API now knows who calls (session cookie, `lib/access.ts`); the role checks come in step 3._
- **The token sits in `localStorage`** (`apps/admin-dashboard/src/app/core/state/auth.store.ts`), where any script on the page can read it. Sign-up writes `'fake-jwt-token'` there; the front end then believes it is signed in. _Branch: fixed. Better Auth keeps the session in Postgres; the browser holds only an HttpOnly, Secure, SameSite=Lax cookie, and the front end asks `GET /api/auth/session` who is signed in. Sign-up is closed._
- **Login has no limit.** `POST /auth/login` compares plain-text passwords hard-coded in `routes/auth.ts`, as often as anyone likes. _Branch: fixed. Passwords are hashed by Better Auth; 5 failures per email and 30 per IP in 15 minutes, counted in Postgres with one `insert ... on conflict ... returning` taken before the password is checked, so parallel requests can't slip past (`test/login.test.ts` sends 30 at once). Keys are HMACs: the table holds no email and no IP. One answer for an unknown email, a wrong password and a blocked account._
- **The write limit keys on headers the caller sets.** `hono-rate-limiter` takes `X-Forwarded-For` (anyone can send a new value each time) or else the `Host` header (the same for everyone, so one caller can use up everyone's quota). _Branch: the write limit keys on the signed-in account; the login throttle reads the client IP only from the proxies we trust (`TRUSTED_PROXY_HOPS`; the Worker overwrites `X-Forwarded-For` with Cloudflare's `CF-Connecting-IP`)._
- **The roles in the UI are decoration.** `canEdit`, `canDelete` and `setRole` in the auth store hide buttons; the server never asks. _Branch: the role switch signs in again as another demo account, so the role is the server's; the server checks it in step 3._

Also on the branch: writes need an `Origin` header from the dashboard (second lock behind SameSite), a 32 KB body limit, `Cache-Control: no-store` on every answer, `application/problem+json` errors without stack traces, and the API connects to Postgres as `app_runtime`, a role with row rights only (`nx run api:db-app-role`).

## The route walk

`apps/api/test/route-walk.test.ts` calls every route as anonymous, viewer, editor and admin, once with the plain path and once with the first letter after `/api/` percent-encoded (`/api/%75sers`: Hono decodes it and runs `/api/users`, so a check on the raw path would miss it). An allowed call must reach the handler (not 401, 403 or 404, no 5xx); a refused one must answer 401 for anonymous and 403 for a signed-in role that is too low.

The list of routes comes from the app (`app.routes`), not from the test: a new route fails the walk until someone adds it to the policy in the test and to the table above.

Each test run gets its own in-memory Postgres (PGlite) with the demo accounts seeded; `sessionFor` signs in as each role through `POST /api/auth/demo`. Run it: `pnpm exec nx test api`.

**Baseline (step 0): 28 of 81 cases fail**, every one of them a call that should be refused and isn't. The test is committed red on purpose.

**After step 2: 28 of 105 fail** (three new auth routes, open to anyone, add 24 passing cases). The same 28: sign-in now works, but no route checks the role yet.
