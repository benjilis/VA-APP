import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

/** Dialogue de refus d'un congé : motif facultatif (F18-C2). Ferme avec le motif, ou sans résultat si annulé. */
@Component({
  selector: 'app-refus-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Refuser le congé</h2>
    <mat-dialog-content class="contenu">
      <mat-form-field>
        <mat-label>Motif</mat-label>
        <textarea matInput rows="3" aria-label="Motif du refus" [formControl]="motif" cdkFocusInitial></textarea>
        <mat-hint>Facultatif</mat-hint>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="ref.close()">Annuler</button>
      <button matButton="filled" type="button" (click)="ref.close(motif.value)">Refuser</button>
    </mat-dialog-actions>
  `,
  styles: `.contenu { min-width: 360px; } mat-form-field { width: 100%; }`,
})
export class RefusDialog {
  protected readonly ref = inject<MatDialogRef<RefusDialog, string>>(MatDialogRef);
  protected readonly motif = new FormControl('', { nonNullable: true });
}
