import type { User } from '@admin-dashboard-nx-monorepo/models';
import { Hono } from 'hono';
import type { UsersStore } from '../data/users-store';
import type { AppEnv } from '../lib/access';

export function usersRoutes(store: UsersStore) {
  const usersRoute = new Hono<AppEnv>();

  usersRoute.get('/', c => {
    const users = store.all();
    const page = parseInt(c.req.query('page') || '1', 10); // Default to page 1
    const size = parseInt(c.req.query('size') || '5', 10); // Default to 5 items per page

    if (page < 1 || size < 1) {
      return c.json({ error: 'Invalid pagination parameters' }, 400);
    }

    const totalUsers = users.length;
    const totalPages = Math.ceil(totalUsers / size);

    if (page > totalPages) {
      return c.json({ error: 'Page out of range' }, 404);
    }

    const offset = (page - 1) * size;
    const paginatedUsers = users.slice(offset, offset + size);

    return c.json({
      data: paginatedUsers,
      meta: {
        totalItems: totalUsers,
        totalPages,
        currentPage: page,
        pageSize: size,
      },
      message: null,
      code: null,
    });
  });

  usersRoute.get('/stats', c => {
    const stats = store.all().reduce(
      (acc, user) => {
        acc[user.role] = (acc[user.role] || 0) + 1;
        return acc;
      },
      {} as { [key: string]: number }
    );
    return c.json(stats);
  });

  usersRoute.post('/', async c => {
    const body = await c.req.json();
    const newUser = { id: crypto.randomUUID(), ...body } as User;
    store.all().unshift(newUser);
    return c.json(newUser, 201);
  });

  usersRoute.put('/:id', async c => {
    const id = c.req.param('id');
    const updatedUser = await c.req.json();
    const users = store.all();
    const index = users.findIndex(u => u.id === id);
    if (index === -1) {
      return c.json({ error: 'User not found' }, 404);
    }
    users[index] = { ...users[index], ...updatedUser };
    return c.json(users[index]);
  });

  usersRoute.delete('/:id', c => {
    const id = c.req.param('id');
    const users = store.all();
    const index = users.findIndex(u => u.id === id);
    if (index === -1) {
      return c.json({ error: 'User not found' }, 404);
    }
    users.splice(index, 1);
    return c.json({ deleted: true });
  });

  usersRoute.post('/reset', c => c.json({ reset: true, users: store.reset() }));

  return usersRoute;
}
