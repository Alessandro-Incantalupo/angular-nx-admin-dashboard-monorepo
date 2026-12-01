import { HttpErrorResponse } from '@angular/common/http';
import { getHttpErrorMessage } from './http-error-message.util';

const problem = (status: number, body: object) =>
  new HttpErrorResponse({ status, error: body, url: '/api/users/1' });

describe('getHttpErrorMessage', () => {
  it('shows the API problem detail: why the server refused', () => {
    const err = problem(403, {
      title: 'You are not allowed to do this',
      detail:
        'This needs the editor role or higher; you are signed in as viewer.',
    });
    expect(getHttpErrorMessage(err)).toBe(
      'This needs the editor role or higher; you are signed in as viewer.'
    );
  });

  it('falls back to the problem title', () => {
    expect(
      getHttpErrorMessage(problem(401, { title: 'Sign in to continue' }))
    ).toBe('Sign in to continue');
  });

  it('keeps the 429 message when the body says nothing', () => {
    expect(getHttpErrorMessage(problem(429, {}))).toBe(
      'Too many requests. Please wait and try again.'
    );
  });
});
