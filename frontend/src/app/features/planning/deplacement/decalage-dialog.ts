import { ApplicationRef, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { joursDecalageValide } from './deplacement';

const MESSAGE = 'Saisissez un nombre entier entre -365 et 365.';

/** Demande un nombre de jours pour décaler la sélection ; se ferme avec ce nombre ou `undefined` (F11-C3). */
@Component({
  selector: 'app-decalage-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Décaler la sélection</h2>
    <mat-dialog-content>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Nombre de jours</mat-label>
        <input matInput type="text" inputmode="numeric" autocomplete="off" cdkFocusInitial
          [errorStateMatcher]="matcher" [value]="saisie()" [attr.aria-invalid]="erreur() ? true : null"
          (input)="saisir($any($event.target).value)" (keydown.enter)="decaler()" />
        <mat-hint>Négatif pour reculer dans le temps.</mat-hint>
      </mat-form-field>
      @if (erreur()) {
        <p class="erreur" role="alert">{{ erreur() }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="annuler()">Annuler</button>
      <button matButton="filled" type="button" (click)="decaler()">Décaler</button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-form-field { width: 100%; min-width: 280px; }
    .erreur { margin: 8px 0 0; color: var(--pl-surcharge); font-size: 13px; }
  `,
})
export class DecalageDialog {
  private readonly app = inject(ApplicationRef);
  private readonly ref = inject<MatDialogRef<DecalageDialog, number | undefined>>(MatDialogRef);

  protected readonly saisie = signal('');
  protected readonly erreur = signal('');
  protected readonly matcher: ErrorStateMatcher = { isErrorState: () => this.erreur() !== '' };

  constructor() {
    // Le champ Material (libellé, aide) n'est complet qu'après un passage de détection : on ne l'attend pas du planificateur.
    queueMicrotask(() => this.app.tick());
  }

  protected saisir(valeur: string): void {
    this.saisie.set(valeur);
    this.erreur.set('');
  }

  protected decaler(): void {
    const texte = this.saisie().trim();
    const jours = Number(texte);
    if (texte === '' || !joursDecalageValide(jours)) {
      this.erreur.set(MESSAGE);
      return;
    }
    this.ref.close(jours);
  }

  protected annuler(): void {
    this.ref.close(undefined);
  }
}
