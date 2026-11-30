import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { MESSAGE_MOT_DE_PASSE_COURT, MOT_DE_PASSE_MIN } from '../../core/domain/compte.model';
import { NotificationService } from '../../core/notifications/notification.service';

const MESSAGE_DIFFERENT = 'Les deux mots de passe ne correspondent pas.';
const MESSAGE_ACTUEL_VIDE = 'Saisissez votre mot de passe actuel.';

interface ErreursChamps {
  actuel?: string;
  nouveau?: string;
  confirmation?: string;
}

/** Changement du mot de passe de l'utilisateur connecté ; obligatoire à la première connexion ou après réinitialisation. */
@Component({
  selector: 'app-mot-de-passe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <main class="page">
      <section class="carte">
        <span class="marque" aria-hidden="true">P</span>
        <h1>Changer le mot de passe</h1>
        @if (auth.doitChangerMotDePasse()) {
          <p class="obligation">Vous devez changer votre mot de passe avant de continuer.</p>
        } @else {
          <p class="aide">Choisissez un mot de passe d'au moins 12 caractères.</p>
        }
        <form [formGroup]="form" (ngSubmit)="valider()" novalidate>
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Mot de passe actuel</mat-label>
            <input matInput type="password" formControlName="actuel" data-testid="mot-de-passe-actuel" autocomplete="current-password" />
          </mat-form-field>
          @if (erreurs().actuel; as m) { <p class="champ-erreur">{{ m }}</p> }
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Nouveau mot de passe</mat-label>
            <input matInput type="password" formControlName="nouveau" data-testid="mot-de-passe-nouveau" autocomplete="new-password" />
          </mat-form-field>
          @if (erreurs().nouveau; as m) { <p class="champ-erreur">{{ m }}</p> }
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Confirmation du nouveau mot de passe</mat-label>
            <input matInput type="password" formControlName="confirmation" data-testid="mot-de-passe-confirmation" autocomplete="new-password" />
          </mat-form-field>
          @if (erreurs().confirmation; as m) { <p class="champ-erreur">{{ m }}</p> }
          @if (erreurServeur(); as m) { <p class="erreur" role="alert">{{ m }}</p> }
          <div class="actions">
            <button matButton="filled" type="submit" [disabled]="enCours()">Changer le mot de passe</button>
            @if (auth.doitChangerMotDePasse()) {
              <button matButton type="button" (click)="deconnexion()">Se déconnecter</button>
            }
          </div>
        </form>
      </section>
    </main>
  `,
  styles: `
    .page { min-height: 100vh; display: grid; place-items: center; background: var(--pl-pin); }
    .carte { background: var(--pl-surface); padding: 32px; border-radius: 12px; width: min(440px, 100% - 32px); }
    .marque { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 10px; background: var(--pl-menthe); color: var(--pl-pin); font: 700 24px/1 var(--mat-sys-brand-font, inherit); }
    h1 { margin: 16px 0 4px; font: var(--mat-sys-headline-small); }
    .aide { margin: 0 0 20px; color: var(--pl-encre-2); }
    .obligation { margin: 0 0 20px; padding: 8px 12px; border-radius: 8px; background: var(--pl-alerte-fond); color: var(--pl-alerte-texte); font-weight: 500; }
    form { display: grid; gap: 8px; }
    .champ-erreur, .erreur { margin: -4px 0 0; color: var(--pl-surcharge); font: var(--mat-sys-body-small); }
    .erreur { font: var(--mat-sys-body-medium); }
    .actions { display: flex; gap: 8px; margin-top: 8px; }
  `,
})
export class MotDePasse {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  protected readonly form = new FormGroup({
    actuel: new FormControl('', { nonNullable: true }),
    nouveau: new FormControl('', { nonNullable: true }),
    confirmation: new FormControl('', { nonNullable: true }),
  });
  protected readonly erreurs = signal<ErreursChamps>({});
  protected readonly erreurServeur = signal<string | null>(null);
  protected readonly enCours = signal(false);

  protected valider(): void {
    if (this.enCours()) return;
    const { actuel, nouveau, confirmation } = this.form.getRawValue();
    const erreurs: ErreursChamps = {};
    if (actuel === '') erreurs.actuel = MESSAGE_ACTUEL_VIDE;
    if (nouveau.length < MOT_DE_PASSE_MIN) erreurs.nouveau = MESSAGE_MOT_DE_PASSE_COURT;
    else if (confirmation !== nouveau) erreurs.confirmation = MESSAGE_DIFFERENT;
    this.erreurs.set(erreurs);
    this.erreurServeur.set(null);
    if (Object.keys(erreurs).length > 0) return;

    this.enCours.set(true);
    this.auth.changerMotDePasse(actuel, nouveau).subscribe({
      next: () => {
        this.enCours.set(false);
        this.notifications.succes('Mot de passe modifié.');
        void this.router.navigateByUrl('/');
      },
      error: (e: unknown) => {
        this.enCours.set(false);
        this.erreurServeur.set(e instanceof Error ? e.message : 'Une erreur est survenue. Réessayez.');
      },
    });
  }

  protected deconnexion(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
