# Changelog

All notable changes to `@admin-dashboard-nx-monorepo/design-system`. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [semver](https://semver.org/) (below 1.0, a breaking change bumps the minor).

## 0.1.0 (unreleased)

### Added

- `dsButton` directive for native buttons and links: variants, sizes, `full`, `disabled`, `loading`.
- `ds-text-field` with `dsInput`: a visible label, a hint and an error linked to a native control; works with reactive forms, signal forms and `ngModel`.
- `ds-dialog` on the native `<dialog>`: `[(open)]`, heading and description, `alertdialog`, Esc, backdrop, focus back to the opener.
- `ds-data-table`: caption, sortable columns with `aria-sort`, cell templates, empty state, pager for server-side pages.
- `destructive-text` colour token for error text that passes 4.5:1 in the light and dark themes.

### Migration (inside the dashboard)

- `button[app-button]` → `button[dsButton]`: `tone`/`impact` become `variant`, `size` `small|medium|large` becomes `sm|md|lg`, `(buttonClick)` becomes `(click)`. Buttons without a `type` are no longer submit buttons.
- PrimeNG `p-table` + `p-paginator` on the users page → `ds-data-table`; `p-dialog` and `window.confirm` → `ds-dialog`.
