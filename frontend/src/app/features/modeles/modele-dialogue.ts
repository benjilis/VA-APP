import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Observable, firstValueFrom } from 'rxjs';
import { LONGUEUR_NOTE_MAX, MODELE_NOM_MAX } from '../../core/domain/constantes';
import { NotificationService } from '../../core/notifications/notification.service';
import { ModeleService } from '../../core/services/modele.service';
import { nomModeleEnDouble, nomModeleValide } from './modeles.regles';

export interface DonneesModeleDialogue {
  titre: string;
  nom: string;
  /** `null` : pas de champ « Description » (renommage). */
  description: string | null;
  /** Modèle renommé : exclu de la détection des doublons. */
  idExclu?: string;
  messageSucces: string;
  /** Écrit le modèle ; appelée une fois le nom validé. */
  enregistrer: (nom: string, description: string) => Observable<unknown>;
}

/** Ouvre le dialogue et le rend aussitôt (formulaire prérempli dès l'ouverture). */
export function ouvrirModeleDialogue(dialog: MatDialog, data: DonneesModeleDialogue): MatDialogRef<ModeleDialogue, boolean> {
  const ref = dialog.open<ModeleDialogue, DonneesModeleDialogue, boolean>(ModeleDialogue, { data, width: '480px', maxWidth: '95vw' });
  ref.componentRef?.changeDetectorRef.detectChanges();
  return ref;
}

/** Dialogue de saisie du nom (et de la description) d'un modèle : enregistrement depuis une fiche, renommage (F29-C2, C4, C6). */
@Component({
  selector: 'app-modele-dialogue',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="enregistrer()" novalidate>
      <h2 mat-dialog-title>{{ donnees.titre }}</h2>
      <mat-dialog-content class="contenu">
        <mat-form-field>
          <mat-label>Nom du modèle</mat-label>
          <input matInput formControlName="nom" aria-label="Nom du modèle" autocomplete="off" cdkFocusInitial />
        </mat-form-field>
        @if (donnees.description !== null) {
          <mat-form-field>
            <mat-label>Description</mat-label>
            <textarea matInput rows="3" formControlName="description" aria-label="Description"></textarea>
          </mat-form-field>
        }
        @if (erreur(); as e) { <p class="erreur" role="alert">{{ e }}</p> }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" (click)="dialogRef.close(false)">Annuler</button>
        <button matButton="filled" type="submit">Enregistrer</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .contenu { display: grid; min-width: min(420px, 80vw); padding-top: var(--pl-espace-2) !important; }
    .erreur { margin: 0; color: var(--pl-surcharge); font: var(--mat-sys-body-medium); }
  `,
})
export class ModeleDialogue {
  protected readonly donnees = inject<DonneesModeleDialogue>(MAT_DIALOG_DATA);
  protected readonly dialogRef = inject<MatDialogRef<ModeleDialogue, boolean>>(MatDialogRef);
  private readonly modeles = inject(ModeleService);
  private readonly notifications = inject(NotificationService);

  protected readonly erreur = signal<string | null>(null);
  private enCours = false;

  protected readonly form = new FormGroup({
    nom: new FormControl(this.donnees.nom, { nonNullable: true }),
    description: new FormControl(this.donnees.description ?? '', { nonNullable: true }),
  });

  protected async enregistrer(): Promise<void> {
    if (this.enCours) return;
    const { nom, description } = this.form.getRawValue();
    if (!nomModeleValide(nom)) {
      this.erreur.set(nom.trim() === '' ? 'Saisissez un nom.' : `Saisissez au plus ${MODELE_NOM_MAX} caractères.`);
      return;
    }
    if (description.length > LONGUEUR_NOTE_MAX) {
      this.erreur.set(`Saisissez au plus ${LONGUEUR_NOTE_MAX} caractères pour la description.`);
      return;
    }
    this.enCours = true;
    try {
      const existants = await firstValueFrom(this.modeles.list());
      if (nomModeleEnDouble(nom, existants, this.donnees.idExclu)) {
        this.erreur.set('Un modèle porte déjà ce nom.');
        return;
      }
      await firstValueFrom(this.donnees.enregistrer(nom.trim(), description));
      this.notifications.succes(this.donnees.messageSucces);
      this.dialogRef.close(true);
    } catch {
      this.notifications.erreur();
    } finally {
      this.enCours = false;
    }
  }
}
