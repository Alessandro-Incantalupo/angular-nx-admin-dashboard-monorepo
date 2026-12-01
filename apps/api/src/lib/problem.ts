import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

const titles: Record<number, string> = {
  400: 'The request is not valid',
  401: 'Sign in to continue',
  403: 'You are not allowed to do this',
  404: 'Not found',
  413: 'The request is too large',
  422: 'Some fields need attention',
  409: 'This clashes with the current data',
  429: 'Too many attempts',
  500: 'Something went wrong on our side',
};

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: { path: string; message: string }[];
}

/** An `application/problem+json` response (RFC 9457). Never carries a stack trace. */
export function problem(
  c: Context,
  status: ContentfulStatusCode,
  extra: Partial<Omit<Problem, 'status'>> = {},
  headers: Record<string, string> = {}
) {
  const body: Problem = {
    type: 'about:blank',
    title: titles[status] ?? 'Error',
    status,
    ...extra,
  };
  return c.body(JSON.stringify(body), status, {
    'Content-Type': 'application/problem+json',
    ...headers,
  });
}
