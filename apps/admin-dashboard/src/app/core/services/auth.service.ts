import { AccountRole, SessionUser } from '@admin-dashboard-nx-monorepo/models';
import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { BASE_URL } from '@core/providers/base-url';
import { WHITELISTED_API } from '@core/interceptors/base-response.interceptor';

/**
 * Sign-in calls. The session lives in an HttpOnly cookie the browser sends by
 * itself: no token reaches this code, nothing goes to localStorage.
 */
@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly authUrl = `${inject(BASE_URL)}/auth`;
  // Auth answers aren't wrapped in BaseResponse.
  private readonly context = new HttpContext().set(WHITELISTED_API, true);

  /** The signed-in account, or null. */
  session() {
    return this.http.get<SessionUser | null>(`${this.authUrl}/session`, {
      context: this.context,
    });
  }

  login(email: string, password: string) {
    return this.http.post<SessionUser>(
      `${this.authUrl}/login`,
      { email, password },
      { context: this.context }
    );
  }

  /** "Sign in as": one of the three demo accounts, password kept on the server. */
  signInAs(role: AccountRole) {
    return this.http.post<SessionUser>(
      `${this.authUrl}/demo`,
      { role },
      { context: this.context }
    );
  }

  logout() {
    return this.http.post<void>(`${this.authUrl}/logout`, null, {
      context: this.context,
    });
  }

  /** Full-page navigation: GitHub's consent screen, then back to `/`. */
  readonly githubUrl = `${this.authUrl}/github`;
}
