import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Observable, map } from 'rxjs';

export interface DonneesConfirmation {
  message: string;
  libelle: string;
}

@Component({
  selector: 'app-confirmation-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <mat-dialog-content>{{ donnees.message }}</mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton [mat-dialog-close]="false">Annuler</button>
      <button matButton="filled" [mat-dialog-close]="true" cdkFocusInitial>{{ donnees.libelle }}</button>
    </mat-dialog-actions>
  `,
})
export class ConfirmationDialog {
  protected readonly donnees = inject<DonneesConfirmation>(MAT_DIALOG_DATA);
}

/** Ouvre la confirmation et émet true si l'utilisateur confirme, false sinon. */
export function confirmer(dialog: MatDialog, message: string, libelle = 'Confirmer'): Observable<boolean> {
  return dialog
    .open<ConfirmationDialog, DonneesConfirmation, boolean>(ConfirmationDialog, {
      data: { message, libelle },
      maxWidth: '440px',
    })
    .afterClosed()
    .pipe(map((resultat) => resultat === true));
}
