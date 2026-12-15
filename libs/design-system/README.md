# @admin-dashboard-nx-monorepo/design-system

The dashboard's component library: four accessible Angular components and the theme they're styled with. Standalone, OnPush and signal-based (Angular 22), built with ng-packagr, versioned on its own (`package.json`, see [CHANGELOG.md](./CHANGELOG.md)).

```ts
import { ButtonDirective, DataTableComponent, CellDefDirective, DialogComponent, DialogActionsDirective, TextFieldComponent, InputDirective } from '@admin-dashboard-nx-monorepo/design-system';
```

## Components

### Button: `button[dsButton]`, `a[dsButton]`

A directive on the native element, so the role, keyboard handling and form behaviour stay the browser's.

```html
<button dsButton (click)="save()">Save</button>
<button dsButton variant="danger" size="sm" [attr.aria-label]="'Delete ' + user.name">Delete</button>
<a dsButton variant="secondary" routerLink="stats">View statistics</a>
```

- `variant`: `primary` (default), `secondary`, `ghost`, `danger`. `size`: `sm`, `md` (default), `lg`. `full`, `disabled`, `loading`.
- A `<button>` without a `type` gets `type="button"`: write `type="submit"` on submit buttons.
- `loading` sets `aria-busy` and disables the button. A disabled link gets `aria-disabled` and doesn't navigate.
- Icon-only buttons need an `aria-label`. When a button shows a word, the label starts with that word (WCAG 2.5.3).

### Text field: `ds-text-field` + `[dsInput]`

The field wraps a native `input`, `select` or `textarea`, so reactive forms, signal forms and `ngModel` all bind to the control directly.

```html
<ds-text-field label="Email" hint="We never share it" [error]="emailError()" required>
  <input dsInput type="email" [formField]="form.email" />
</ds-text-field>
```

- The visible label is linked with `for`/`id`, and an `id` you set on the control is respected.
- The hint and the error are linked with `aria-describedby`. While `error` is a non-empty string the control has `aria-invalid="true"`, and the message is announced (`aria-live="polite"`).
- `required` shows an `*` (hidden from screen readers) and sets `aria-required`. It doesn't add the native `required` attribute, so the browser's own validation bubbles don't hide the app's messages.

### Dialog: `ds-dialog`

Built on the native `<dialog>` with `showModal()`: the browser makes the page behind it inert, keeps it in the top layer and closes it on Esc.

```html
<ds-dialog role="alertdialog" heading="Delete user?" [description]="name + ' will be removed.'" [(open)]="confirmOpen">
  <div dsDialogActions>
    <button dsButton variant="secondary" autofocus (click)="confirmOpen.set(false)">Cancel</button>
    <button dsButton variant="danger" (click)="delete()">Delete</button>
  </div>
</ds-dialog>
```

- `[(open)]` is the only state. Esc, the close button (`closeLabel`, default "Close") and a backdrop click (`closeOnBackdrop`) all set it to false, and `(closed)` fires once.
- `heading` names the dialog (`aria-labelledby`) and `description` describes it (`aria-describedby`). Use `role="alertdialog"` for confirmations.
- Focus goes inside on open (the first focusable element, or the one with `autofocus`) and back to the opener on close. If the opener is gone, for example a deleted row, move focus yourself after `(closed)`.

### Data table: `ds-data-table`

A real `<table>` with a caption, sortable columns and a pager for server-side pages.

```html
<ds-data-table caption="Users" captionHidden [rows]="users()" [columns]="columns" [rowKey]="byId" [page]="page()" [pageSize]="size()" [total]="total()" (pageChange)="load($event)">
  <ng-template dsCell="actions" let-row>
    <button dsButton size="sm" [attr.aria-label]="'Edit ' + row.name">Edit</button>
  </ng-template>
</ds-data-table>
```

- `columns`: `{ key, header, sortable?, value?, align? }`. Cells print `value(row)` or `row[key]` unless an `ng-template dsCell="key"` is given.
- The caption names the table (`captionHidden` keeps it for screen readers only), and headers have `scope="col"`.
- A sortable header is a button, and its `<th>` carries `aria-sort`. Sorting is client-side, over the rows given: ascending first, then it toggles.
- The pager appears when `total` is set: a labelled `<nav>`, Previous/Next, the range ("6–10 of 12") in a polite live region, and a labelled rows-per-page select. It only emits `pageChange`; slicing the data is the server's job. All labels are inputs, for translation.

## Styles

`src/styles/theme.css` is the Tailwind 4 theme for the whole app (tokens, the light and dark themes, colour themes via `data-theme`). `nx run design-system:build-styles` writes it to `dist/libs/design-system/styles.css`, which the app loads. The components only use token classes (`bg-primary`, `text-muted-foreground`, `border-border`, `text-destructive-text`, ...), so they follow the active theme.

## Commands

|                              |                                                                   |
| ---------------------------- | ----------------------------------------------------------------- |
| `nx test design-system`      | unit tests (Vitest through `@angular/build:unit-test`, jsdom)     |
| `nx lint design-system`      | ESLint with the Angular template accessibility rules, `ds` prefix |
| `nx build design-system`     | the package, in `dist/libs/design-system/package`                 |
| `nx e2e admin-dashboard-e2e` | the app's Playwright flows that use these components, with axe    |

## Versioning

The version is semver, in `package.json`, and every release gets a line in [CHANGELOG.md](./CHANGELOG.md). A breaking change is any change to a selector, an input or output name or type, a content slot, or the accessibility contract above. It needs a major version (a minor while below 1.0) and a "Migration" note in the changelog saying what to change in the calling code. The package is `private` today: the app consumes it from source through the workspace path alias.
