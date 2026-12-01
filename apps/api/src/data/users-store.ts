import type { User } from '@admin-dashboard-nx-monorepo/models';
import { getNextResetMs } from '@app-info';
import { users as seed } from './users';

const copy = (list: User[]): User[] => list.map(u => ({ ...u }));

/**
 * The made-up users the dashboard manages, in memory. Every app (and every
 * test) gets its own list; the demo puts it back at the top of every hour.
 */
export function createUsersStore(options: { hourlyReset?: boolean } = {}) {
  let users = copy(seed);
  const store = {
    all: () => users,
    reset: () => {
      users = copy(seed);
      return users;
    },
  };
  if (options.hourlyReset) {
    const hour = 60 * 60 * 1000;
    setTimeout(function scheduleReset() {
      store.reset();
      setTimeout(scheduleReset, hour).unref?.();
    }, getNextResetMs()).unref?.();
  }
  return store;
}

export type UsersStore = ReturnType<typeof createUsersStore>;
