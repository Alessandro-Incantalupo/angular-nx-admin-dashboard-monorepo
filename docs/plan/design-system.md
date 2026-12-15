# Design system (`libs/design-system`)

Goal: a small, versioned Angular component library that the dashboard really uses, with unit tests and Playwright flows (keyboard and axe). Started 2026-12-14 on `night/2026-12-14`.

## What it replaces

| Component                                                                                                                      | Replaces in the app                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `button[dsButton]` (attribute on a native button or link)                                                                      | `shared/button` (`button[app-button]`) and the hand-styled buttons on the users page                                 |
| `ds-text-field` + `input[dsInput]`/`select[dsInput]` (label, hint, error wired with `for`, `aria-describedby`, `aria-invalid`) | placeholder-only inputs in the add-user forms (signal and reactive) and the edit form                                |
| `ds-dialog` (native `<dialog>` with `showModal()`, titled, Esc, focus back to the opener)                                      | PrimeNG `p-dialog` for "Add user"; `window.confirm` for delete; PrimeNG inline row editing (edit now opens a dialog) |
| `ds-data-table` (caption, column headers with `scope`, sortable columns with `aria-sort`, cell templates, empty state, pager)  | PrimeNG `p-table` + `p-paginator` on the users page (`shared/prime-ng-table`)                                        |

PrimeNG stays for the menu chips, the `features/ui/table` demo and the theme preset. `feature/primeng-tables` is older work already on `main` as `shared/prime-ng-table`.

## Steps

- [x] 1. Library build and tests: ng-packagr build (`@angular/build:ng-packagr`, `package.json` version 0.1.0), Vitest through `@angular/build:unit-test`, scaffold removed, Tailwind scans the library. Check: `nx run-many -t build test lint -p design-system`.
- [x] 2. Components with unit tests: button, text field, dialog, data table. Check: `nx test design-system`, `nx lint design-system`.
- [x] 3. App uses them: users page (table, add/edit/delete dialogs, forms), sign-in/sign-up/profile/error buttons; `shared/button` and `shared/prime-ng-table` deleted. Check: `nx run-many -t lint test build -p admin-dashboard`.
- [x] 4. Playwright: chromium on its own port, API faked with `page.route` (in-memory users and login), flows: add a user with the keyboard only, delete with confirm (Esc cancels, focus returns), sort and page the table; axe on the users page and on an open dialog. Check: `nx e2e admin-dashboard-e2e`.
- [x] 5. README of the library (components, a11y contract, versioning and changelog).

## Decisions

- e2e fakes the API in the browser (`page.route`) instead of starting `apps/api`: no port 3100 clash with a running API, nothing written to the deployed API, deterministic data.
- e2e runs Chromium only (the only Playwright browser installed here).
- Native `<dialog>` instead of a CDK overlay: no new dependency, the browser gives modality, inert background and Esc.
- axe in e2e asserts zero violations on the users page's own content and on every dialog; the rest of the shell is scanned and attached to the report (`axe-full-page.json`) but not asserted yet.

## Next

- Shell violations axe found on 2026-12-15 (not fixed, outside the design system): the sidebar's icon-only toggle has no name (`button-name`, `layouts/main-layout/components/sidebar/sidebar.component.html:25`); 19 `color-contrast` hits (10 sidebar labels, 5 footer items, 2 abilities-card paragraphs, the version badge, the success toast); ngx-sonner's toast `<ol>` has non-`<li>` children (`list`). Once fixed, widen the axe assertion to the full page.
- No CI runs lint, tests or e2e yet (the workflows only deploy). A pull-request workflow with `nx affected -t lint test build e2e` (plus `playwright install --with-deps chromium`) would make the proof visible.
- Sorting is client-side over the current page; server-side sort needs the API to accept `sort`.
- The store's inline-editing API (`startEditing`, `cancelEditing`, `restoreUser`, `clonedUsers`) is unused since editing moved to a dialog.
