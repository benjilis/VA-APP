import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, catchError, filter, switchMap, tap } from 'rxjs';
import { NotificationService } from '../../../core/notifications/notification.service';
import { DonneesDemoService } from '../../../core/services/donnees-demo.service';
import { confirmer } from '../../../shared/ui/confirmation-dialog';

/** Onglet « Données » des paramètres : retour au jeu de démonstration (F02-C5). */
@Component({
  selector: 'app-parametres-donnees',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule],
  template: `
    <h2 class="titre">Données de démonstration</h2>
    <p class="aide">
      Les données de cette maquette sont enregistrées dans ce navigateur. Vous pouvez les remplacer à tout
      moment par le jeu de démonstration initial.
    </p>
    <button matButton="outlined" type="button" (click)="reinitialiser()">
      Réinitialiser les données de démonstration
    </button>
  `,
  styles: `
    .titre { margin: 0 0 4px; font: var(--mat-sys-title-large); }
    .aide { margin: 0 0 16px; max-width: 60ch; color: var(--pl-encre-2); }
  `,
})
export class ParametresDonnees {
  private readonly donnees = inject(DonneesDemoService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  protected reinitialiser(): void {
    confirmer(
      this.dialog,
      'Toutes les données seront remplacées par le jeu de démonstration initial. Vos modifications seront perdues.',
    )
      .pipe(
        filter(Boolean),
        switchMap(() =>
          this.donnees.reinitialiser().pipe(
            tap(() => this.notifications.succes('Données de démonstration rétablies.')),
            catchError(() => {
              this.notifications.erreur();
              return EMPTY;
            }),
          ),
        ),
      )
      .subscribe();
  }
}
