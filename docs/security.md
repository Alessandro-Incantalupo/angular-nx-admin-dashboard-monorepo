# Security

Who may call what on the API, and the test that proves it.

## Routes: who may call them today, and who should

Roles, lowest to highest: **anonymous** (no session), **viewer** (reads), **editor** (also creates and updates), **admin** (also deletes and resets the demo data). Each role can do everything the roles below it can.

| Route               | Today                                   | Should | Why                                               |
| ------------------- | --------------------------------------- | ------ | ------------------------------------------------- |
| `GET /`             | anyone                                  | anyone | health check for the platform                     |
| `POST /auth/login`  | anyone                                  | anyone | signing in                                        |
| `GET /users`        | anyone                                  | viewer | the list of users: personal data, even if made up |
| `GET /users/stats`  | anyone                                  | viewer | counts per role                                   |
| `POST /users`       | anyone                                  | editor | creates a user                                    |
| `PUT /users/:id`    | anyone                                  | editor | changes a user                                    |
| `DELETE /users/:id` | anyone                                  | admin  | removes a user: can't be undone                   |
| `POST /users/reset` | anyone                                  | admin  | throws away everyone's changes                    |
| `GET /ai/status`    | anyone (only with `AI_PROVIDER=ollama`) | viewer | tells the panel whether a live model runs         |
| `POST /ai/run`      | anyone (only with `AI_PROVIDER=ollama`) | viewer | runs the model: costs GPU time, later money       |

"Today" is `main` at `640ac7a`:

- **Nothing is checked.** The JWT check in `apps/api/src/index.ts` is commented out, so every write is open to anyone who can reach the API.
- **The token sits in `localStorage`** (`apps/admin-dashboard/src/app/core/state/auth.store.ts`), where any script on the page can read it. Sign-up writes `'fake-jwt-token'` there; the front end then believes it is signed in.
- **Login has no limit.** `POST /auth/login` compares plain-text passwords hard-coded in `routes/auth.ts`, as often as anyone likes.
- **The write limit keys on headers the caller sets.** `hono-rate-limiter` takes `X-Forwarded-For` (anyone can send a new value each time) or else the `Host` header (the same for everyone, so one caller can use up everyone's quota).
- **The roles in the UI are decoration.** `canEdit`, `canDelete` and `setRole` in the auth store hide buttons; the server never asks.

## The route walk

`apps/api/test/route-walk.test.ts` calls every route as anonymous, viewer, editor and admin, once with the plain path and once with its first letter percent-encoded (`/%75sers`: Hono decodes it and runs `/users`, so a check on the raw path would miss it). An allowed call must reach the handler (not 401, 403 or 404, no 5xx); a refused one must answer 401 for anonymous and 403 for a signed-in role that is too low.

The list of routes comes from the app (`app.routes`), not from the test: a new route fails the walk until someone adds it to the policy in the test and to the table above.

Run it: `pnpm exec nx test api`.

**Baseline (step 0): 28 of 81 cases fail**, every one of them a call that should be refused and isn't. The test is committed red on purpose.
