import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Proves the library build and test setup; replaced by real components in step 2. */
@Component({
  selector: 'ds-placeholder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span>Design system</span>`,
})
export class Placeholder {}
