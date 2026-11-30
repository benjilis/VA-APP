import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AuthUser } from '../../core/auth/auth.model';
import { LIBELLE_ROLE, rolePrincipal } from '../../core/auth/droits';

/** Écran de connexion simulant le sélecteur de compte Microsoft Entra ID. */
@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <main class="login">
      <section class="carte">
        <span class="marque" aria-hidden="true">P</span>
        <h1>Planif</h1>
        @if (auth.modeConnexion === 'formulaire') {
          <p class="aide">Planning de projets et de capacité. Connectez-vous avec votre identifiant.</p>
          <form class="formulaire" [formGroup]="form" (ngSubmit)="connecter()" novalidate>
            <mat-form-field>
              <mat-label>Identifiant</mat-label>
              <input matInput formControlName="identifiant" data-testid="identifiant" autocomplete="username" autocapitalize="none" spellcheck="false" />
            </mat-form-field>
            <mat-form-field>
              <mat-label>Mot de passe</mat-label>
              <input matInput type="password" formControlName="motDePasse" data-testid="mot-de-passe" autocomplete="current-password" />
            </mat-form-field>
            @if (erreur(); as message) { <p class="erreur" role="alert">{{ message }}</p> }
            <button matButton="filled" type="submit" [disabled]="enCours()">Se connecter</button>
          </form>
        } @else {
        <p class="aide">Planning de projets et de capacité. Choisissez un compte de démonstration pour vous connecter.</p>
        <ul>
          @for (account of auth.availableAccounts(); track account.objectId) {
            <li data-testid="compte">
              <button type="button" (click)="signIn(account.objectId)">
                <span class="avatar" aria-hidden="true">{{ initiales(account.name) }}</span>
                <span class="identite">
                  <span class="name">{{ account.name }}</span>
                  <span class="email">{{ account.email }}</span>
                  <span class="role" data-testid="role-compte">{{ libelleRole(account) }}</span>
                </span>
              </button>
            </li>
          }
        </ul>
        }
      </section>
    </main>
  `,
  styles: `
    .login { min-height: 100vh; display: grid; place-items: center; background: var(--pl-pin); }
    .carte { background: var(--pl-surface); padding: 32px; border-radius: 12px; width: min(420px, 100% - 32px); }
    .marque { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 10px; background: var(--pl-menthe); color: var(--pl-pin); font: 700 24px/1 var(--mat-sys-brand-font, inherit); }
    h1 { margin: 16px 0 4px; font: var(--mat-sys-headline-medium); }
    .aide { margin: 0 0 24px; color: var(--pl-encre-2); }
    ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
    button { width: 100%; display: flex; align-items: center; gap: 12px; text-align: left; padding: 10px 12px; border: 1px solid var(--pl-bordure); border-radius: 8px; background: var(--pl-surface); color: inherit; font: inherit; cursor: pointer; }
    button:hover { background: var(--pl-papier); border-color: var(--pl-accent); }
    button:focus-visible { outline: 2px solid var(--pl-accent); outline-offset: 2px; }
    .avatar { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: var(--pl-accent-clair); color: var(--pl-accent-fonce); font-weight: 600; }
    .identite { display: grid; }
    .name { font-weight: 600; }
    .email { color: var(--pl-encre-2); font-size: 13px; }
    .role { color: var(--pl-accent-fonce); font-size: 12px; font-weight: 500; }
    .formulaire { display: grid; gap: 4px; }
    .formulaire button { width: 100%; justify-content: center; margin-top: 8px; }
    .erreur { margin: 0 0 4px; color: var(--pl-surcharge); font: var(--mat-sys-body-medium); }
  `,
})
export class Login {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly erreur = signal<string | null>(null);
  protected readonly enCours = signal(false);
  protected readonly form = new FormGroup({
    identifiant: new FormControl('', { nonNullable: true }),
    motDePasse: new FormControl('', { nonNullable: true }),
  });

  /** Mode `formulaire` : connexion, puis retour à l'adresse demandée (ou changement de mot de passe obligatoire). */
  protected connecter(): void {
    const { identifiant, motDePasse } = this.form.getRawValue();
    if (this.enCours() || identifiant.trim() === '' || motDePasse === '') return;
    this.erreur.set(null);
    this.enCours.set(true);
    this.auth.connecter(identifiant.trim(), motDePasse).subscribe({
      next: () => {
        this.enCours.set(false);
        if (this.auth.doitChangerMotDePasse()) {
          void this.router.navigateByUrl('/mot-de-passe');
        } else {
          void this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('returnUrl') ?? '/');
        }
      },
      error: (e: unknown) => {
        this.enCours.set(false);
        this.erreur.set(e instanceof Error ? e.message : 'Une erreur est survenue. Réessayez.');
      },
    });
  }

  protected libelleRole(compte: AuthUser): string {
    return LIBELLE_ROLE[rolePrincipal(compte)];
  }

  protected initiales(nom: string): string {
    return nom
      .split(/\s+/)
      .slice(0, 2)
      .map((mot) => mot[0].toUpperCase())
      .join('');
  }

  protected signIn(objectId: string): void {
    if (this.auth.login(objectId)) {
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/planning';
      void this.router.navigateByUrl(returnUrl);
    }
  }
}
