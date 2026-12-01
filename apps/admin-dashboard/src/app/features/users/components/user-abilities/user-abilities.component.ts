import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { provideTranslocoScope, TranslocoDirective } from '@jsverse/transloco';

@Component({
  selector: 'app-user-abilities',
  imports: [TranslocoDirective],
  templateUrl: './user-abilities.component.html',
  styles: ``,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideTranslocoScope('general')],
})
export class UserAbilitiesComponent {
  readonly roleDescription = input<string>('You have no abilities assigned.');
}
