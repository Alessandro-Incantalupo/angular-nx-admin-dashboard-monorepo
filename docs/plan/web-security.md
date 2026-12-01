# Plan: web security, a guarded assistant, evals

Branch `proof/web-security`. Each step is a day or less and ends with something you can check. Route table and status per route: `docs/security.md`.

## Steps

| #   | Step                                                                                                                                   | Done when                                          | Status                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------------- |
| 0   | Route table and a route walk test (each route as anonymous, viewer, editor, admin)                                                     | Table and red test committed                       | done `3b45b65` (28 of 81 failing) |
| 1   | Same origin: a Worker forwards `/api/*` to the API, the front end calls `/api`, CORS removed                                           | The live site reads users through `/api`           | code done `522c80f`, not deployed |
| 2   | Sign-in: Better Auth, Drizzle, Postgres; session cookie; demo accounts; logout; no token in localStorage; login throttle               | Live sign-in and logout; throttle test green       | code done `522c80f`, not deployed |
| 3   | Roles on the server for every route, Zod on bodies, "Sign in with GitHub" as viewer, route walk in CI                                  | Route walk green in CI                             | done `23e0e59` (0 of 121 failing) |
| 4   | Headers and CSP on the Worker, threat model, ASVS level 1 subset, ZAP baseline scan of the live URL                                    | `docs/security.md` complete; ZAP: 0 high, 0 medium | next                              |
| 5   | Live agent behind the session: per-user rate limit and daily budget, server-side checks on tool names and messages, loop up to 6 calls | A signed-in account chats live                     | needs the model decision          |
| 6   | Writes through approval (proposal card, stale check, undo), Playwright run as editor and viewer                                        | Editor approves and undoes; viewer sees 403        |                                   |
| 7   | Eval runner, first 15 cases, code graders, k = 3                                                                                       | `pnpm evals` prints a table                        |                                   |
| 8   | 10 more cases (writes, red lines, injection, roles), baseline, gate in CI or pre-push                                                  | Gate red on a seeded regression, green after       |                                   |
| 9   | Ship and write up: deploy, read real conversations, failure modes, README numbers, new GIF                                             | README section live                                |                                   |
| 10  | Optional: read tools as a remote MCP endpoint behind a scoped, revocable token                                                         | A client lists users; a write is refused           |                                   |

## Before anything goes live (steps 1 to 3)

1. Pick a hosted Postgres. Then on DigitalOcean: env vars, `db-migrate`, app role, seed, health check path `/api`.
2. Deploy the API **before** the web app (the web app now calls `/api` through the Worker).
3. GitHub OAuth app for "Sign in with GitHub": create it and set its two env vars, or leave the button saying it isn't set up.
4. After the deploy, check `TRUSTED_PROXY_HOPS` against the real headers.

## Step 4 notes

- Inline script: the built `index.html` has one (Angular's critical CSS inlining). Either its `sha256` in `script-src`, checked against the build in CI, or Angular's `security.autoCsp`.
- Inline styles: PrimeNG and ApexCharts add them at runtime. Choose: `style-src 'unsafe-inline'` (ZAP reports a medium) or a per-request nonce (the Worker runs for HTML too, `HTMLRewriter` adds the nonce, `providePrimeNG({ csp: { nonce } })`, `ngCspNonce`). **Open.**
- Third parties on every page: Google Fonts (`@import` in `styles.css`) and the GitHub avatar. Self-host both: two fewer origins in the CSP, no visitor IP sent to Google.
- Where headers go: static files through `apps/admin-dashboard/public/_headers`; `/api` answers through Hono's `secureHeaders` in `app.ts`. HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'`, `Permissions-Policy`.
- Threat model: requests sent straight to the DigitalOcean URL skip the Worker and can choose the leftmost `X-Forwarded-For`. The per-email login limit holds; the per-IP one can be dodged. A shared secret header from the Worker to the API closes it.

## Open questions

- Every page needs a session now (guard on the main layout). Step 5's "anonymous visitors keep the replay" needs a public page: decide before step 5.
- Step 5: a live hosted model, or a local one only.
