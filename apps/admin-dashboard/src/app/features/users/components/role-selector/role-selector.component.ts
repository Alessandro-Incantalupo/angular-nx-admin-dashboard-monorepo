import {
  ACCOUNT_ROLES,
  AccountRole,
} from '@admin-dashboard-nx-monorepo/models';
import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';

/**
 * Switches between the three demo accounts. Each button signs in again on the
 * server, so the role that changes is the one the API checks.
 */
@Component({
  selector: 'app-role-selector',
  imports: [TranslocoDirective],
  templateUrl: './role-selector.component.html',
  styles: ``,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleSelectorComponent {
  readonly current = input<AccountRole | null>(null);
  readonly signInAs = output<AccountRole>();

  readonly roles = ACCOUNT_ROLES;
}
