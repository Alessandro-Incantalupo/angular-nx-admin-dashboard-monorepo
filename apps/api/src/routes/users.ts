import type { User } from '@admin-dashboard-nx-monorepo/models';
import { Hono } from 'hono';
import { z } from 'zod';
import type { UsersStore } from '../data/users-store';
import { type AppEnv, requireRole } from '../lib/access';
import { problem } from '../lib/problem';
import { validate } from '../lib/validate';

/**
 * The most users the demo list holds. The assistant reads "all users" as one
 * page of 100, and a full list can't grow memory without bound.
 */
export const MAX_USERS = 100;

const userFields = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  role: z.enum(['admin', 'user', 'guest']),
  status: z.enum(['active', 'inactive']),
});

/** A new user: every field. Unknown keys (an `id` the browser sent) are dropped. */
const createSchema = userFields;

/** A change: any of the fields, at least one. The id comes from the path only. */
const updateSchema = userFields
  .partial()
  .refine(v => Object.keys(v).length > 0, { message: 'Nothing to change.' });

const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(MAX_USERS).default(5),
});

/**
 * The made-up users the dashboard manages. viewer reads; editor also creates
 * and changes; admin also deletes and resets (docs/security.md).
 */
export function usersRoutes(store: UsersStore) {
  const usersRoute = new Hono<AppEnv>();

  usersRoute.get(
    '/',
    requireRole('viewer'),
    validate('query', pageSchema),
    c => {
      const users = store.all();
      const { page, size } = c.req.valid('query');
      const totalUsers = users.length;
      const totalPages = Math.ceil(totalUsers / size);

      if (page > totalPages) {
        return problem(c, 404, { detail: 'Page out of range.' });
      }

      const offset = (page - 1) * size;
      return c.json({
        data: users.slice(offset, offset + size),
        meta: {
          totalItems: totalUsers,
          totalPages,
          currentPage: page,
          pageSize: size,
        },
        message: null,
        code: null,
      });
    }
  );

  usersRoute.get('/stats', requireRole('viewer'), c => {
    const stats = store.all().reduce(
      (acc, user) => {
        acc[user.role] = (acc[user.role] || 0) + 1;
        return acc;
      },
      {} as { [key: string]: number }
    );
    return c.json(stats);
  });

  usersRoute.post(
    '/',
    requireRole('editor'),
    validate('json', createSchema),
    c => {
      const users = store.all();
      if (users.length >= MAX_USERS) {
        return problem(c, 409, {
          detail: `The demo holds at most ${MAX_USERS} users. Delete one, or reset the demo.`,
        });
      }
      const newUser: User = { id: crypto.randomUUID(), ...c.req.valid('json') };
      users.unshift(newUser);
      return c.json(newUser, 201);
    }
  );

  usersRoute.put(
    '/:id',
    requireRole('editor'),
    validate('json', updateSchema),
    c => {
      const id = c.req.param('id');
      const users = store.all();
      const index = users.findIndex(u => u.id === id);
      if (index === -1) return problem(c, 404, { detail: 'User not found.' });
      users[index] = { ...users[index], ...c.req.valid('json') };
      return c.json(users[index]);
    }
  );

  usersRoute.delete('/:id', requireRole('admin'), c => {
    const id = c.req.param('id');
    const users = store.all();
    const index = users.findIndex(u => u.id === id);
    if (index === -1) return problem(c, 404, { detail: 'User not found.' });
    users.splice(index, 1);
    return c.json({ deleted: true });
  });

  usersRoute.post('/reset', requireRole('admin'), c =>
    c.json({ reset: true, users: store.reset() })
  );

  return usersRoute;
}
