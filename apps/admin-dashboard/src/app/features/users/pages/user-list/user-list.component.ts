import {
  ButtonDirective,
  CellDefDirective,
  DataTableComponent,
  DialogActionsDirective,
  DialogComponent,
  PageChange,
} from '@admin-dashboard-nx-monorepo/design-system';
import { User } from '@admin-dashboard-nx-monorepo/models';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { AuthStore } from '@core/state/auth.store';
import { EditFormComponent } from '@features/users/components/edit-form/edit-form.component';
import { RoleSelectorComponent } from '@features/users/components/role-selector/role-selector.component';
import { UserAbilitiesComponent } from '@features/users/components/user-abilities/user-abilities.component';
import { UsersStore } from '@features/users/state/user.store';

import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { toast } from 'ngx-sonner';

import { UserFormSignalComponent } from '../../components/user-form-signal/user-form-signal.component';
import { UserFormComponent } from '../../components/user-form/user-form.component';

@Component({
  selector: 'app-user-list',
  imports: [
    TranslocoDirective,
    UserFormComponent,
    UserFormSignalComponent,
    EditFormComponent,
    RoleSelectorComponent,
    UserAbilitiesComponent,
    RouterLink,
    ButtonDirective,
    DataTableComponent,
    CellDefDirective,
    DialogComponent,
    DialogActionsDirective,
  ],
  templateUrl: './user-list.component.html',
  styles: `
    :host {
      display: block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class UserListComponent {
  protected userStore = inject(UsersStore);
  protected authStore = inject(AuthStore);
  private readonly transloco = inject(TranslocoService);

  private readonly pageHeading =
    viewChild.required<ElementRef<HTMLHeadingElement>>('pageHeading');

  readonly showForm = signal(false);
  readonly useSignalForm = signal(true);

  /** The user in the edit dialog; the dialog is open while `editOpen` is true. */
  readonly editingUser = signal<User | null>(null);
  readonly editOpen = signal(false);

  /** The user in the delete confirmation; `deleteConfirmed` tells Delete from Cancel/Esc once it closes. */
  readonly deletingUser = signal<User | null>(null);
  readonly deleteOpen = signal(false);
  private deleteConfirmed = false;

  readonly roles = [
    { label: 'Guest', value: 'guest' },
    { label: 'User', value: 'user' },
    { label: 'Admin', value: 'admin' },
  ];

  readonly demoCredentials = [
    {
      email: 'admin@example.com',
      password: 'admin123',
      role: 'admin',
      description: 'Full access to create, edit, and delete users',
    },
    {
      email: 'user@example.com',
      password: 'user123',
      role: 'user',
      description: 'Can view and edit users',
    },
  ] as const;

  readonly tabs = signal([
    { name: 'Tab 1' },
    { name: 'Tab 2' },
    { name: 'Tab 3' },
  ]);
  readonly activeTab = signal<string>('Tab 1');

  protected readonly rowKey = (user: User) => user.id;

  /** The pager's "1–5 of 12" text, in the active language. */
  protected readonly rangeLabel = (from: number, to: number, total: number) =>
    this.transloco.translate('users.table.range', { from, to, total });

  quickLogin(userType: 'admin' | 'user') {
    const credentials = this.demoCredentials.find(
      cred => cred.role === userType
    );
    if (credentials) {
      this.authStore.login({
        email: credentials.email,
        password: credentials.password,
      });
    }
  }

  canEditUser(user: User): boolean {
    const currentUser = this.authStore.userData();
    const role = currentUser?.role ?? 'guest';

    const editRules = {
      admin: () => true,
      user: () => user.email !== currentUser?.email && user.role === 'user',
      guest: () => false,
    } as const;

    return (editRules[role] ?? editRules.guest)();
  }

  onEdit(user: User) {
    if (!this.authStore.canEdit()) {
      toast.error('Unauthorized', {
        description: 'You need to be logged in to edit users.',
      });
      return;
    }
    this.editingUser.set(user);
    this.editOpen.set(true);
  }

  saveEdit(user: User) {
    this.userStore.updateUser(user);
    this.editOpen.set(false);
  }

  onDelete(user: User) {
    if (!this.authStore.canDelete()) {
      toast.error('Unauthorized', {
        description: 'Only admins can delete users.',
      });
      return;
    }
    this.deleteConfirmed = false;
    this.deletingUser.set(user);
    this.deleteOpen.set(true);
  }

  confirmDelete() {
    const user = this.deletingUser();
    if (user) {
      this.deleteConfirmed = true;
      this.userStore.deleteUser(user.id);
    }
    this.deleteOpen.set(false);
  }

  onDeleteClosed() {
    const user = this.deletingUser();
    this.deletingUser.set(null);
    if (!user) return;

    if (!this.deleteConfirmed) {
      toast.info('Delete cancelled', {
        description: `User "${user.name}" was not deleted.`,
      });
      return;
    }

    // The row (and the Delete button that opened the dialog) goes away, so focus the page heading.
    // The dialog moves focus back to its opener right after `(closed)`: wait for that to happen first.
    setTimeout(() => this.pageHeading().nativeElement.focus());
  }

  toggleForm() {
    if (!this.authStore.canCreate()) {
      toast.error('Unauthorized', {
        description: 'Only admins can create users.',
      });
      return;
    }
    this.showForm.set(!this.showForm());
  }

  onPageChange({ page, pageSize }: PageChange) {
    this.userStore.loadUsers({ page, rows: pageSize });
  }
}
