import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

/** Écran de connexion simulant le sélecteur de compte Microsoft Entra ID. */
@Component({
  selector: 'app-login',
  template: `
    <main class="login">
      <section class="card">
        <h1>Connexion</h1>
        <p class="hint">Authentification Entra ID simulée : choisissez un compte.</p>
        <ul>
          @for (account of auth.availableAccounts(); track account.objectId) {
            <li>
              <button type="button" (click)="signIn(account.objectId)">
                <span class="name">{{ account.name }}</span>
                <span class="email">{{ account.email }}</span>
              </button>
            </li>
          }
        </ul>
      </section>
    </main>
  `,
  styles: `
    .login { min-height: 100vh; display: grid; place-items: center; background: #f4f5f7; }
    .card { background: #fff; padding: 2rem; border-radius: 8px; width: min(400px, 100% - 2rem); box-shadow: 0 2px 8px rgb(0 0 0 / 0.08); }
    h1 { margin: 0 0 .25rem; font-size: 1.5rem; }
    .hint { color: #5e6c84; margin: 0 0 1.5rem; }
    ul { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
    button { width: 100%; text-align: left; padding: .75rem 1rem; border: 1px solid #dfe1e6; border-radius: 6px; background: #fff; cursor: pointer; display: grid; }
    button:hover { background: #f4f5f7; }
    .name { font-weight: 600; }
    .email { color: #5e6c84; font-size: .875rem; }
  `,
})
export class Login {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  signIn(objectId: string): void {
    if (this.auth.login(objectId)) {
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/';
      void this.router.navigateByUrl(returnUrl);
    }
  }
}
