import { HttpErrorResponse } from '@angular/common/http';

const statusMessages = {
  429: 'Too many requests. Please wait and try again.',
} as const;

/** The API's errors are problem+json (RFC 9457): `detail` says more than `title`. */
function problemMessage(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const { detail, title } = body as { detail?: unknown; title?: unknown };
  if (typeof detail === 'string' && detail) return detail;
  if (typeof title === 'string' && title) return title;
  return null;
}

export function getHttpErrorMessage(
  err: unknown,
  fallback = 'Error fallback'
): string {
  if (err instanceof HttpErrorResponse) {
    return (
      (typeof err.error === 'string' && err.error) ||
      problemMessage(err.error) ||
      statusMessages[err.status as keyof typeof statusMessages] ||
      err.message ||
      fallback
    );
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
