import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { LONGUEUR_NOM_MAX } from '../../../../../core/domain/constantes';
import { Jalon, Projet, StatutJalon } from '../../../../../core/domain/projet.model';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { JalonService } from '../../../../../core/services/jalon.service';

export interface DonneesJalonFormulaire {
  /** Jalon à modifier, `null` pour une création. */
  jalon: Jalon | null;
  projet: Projet;
}

const MESSAGES: Record<string, string> = {
  requis: 'Ce champ est obligatoire.',
  longueurNom: `Saisissez au plus ${LONGUEUR_NOM_MAX} caractères.`,
};

const STATUTS: { valeur: StatutJalon; libelle: string }[] = [
  { valeur: 'a_venir', libelle: 'À venir' },
  { valeur: 'atteint', libelle: 'Atteint' },
  { valeur: 'manque', libelle: 'Manqué' },
];

/** Dialogue de création et de modification d'un jalon (F13-C3). */
@Component({
  selector: 'app-jalon-formulaire',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="enregistrer()" novalidate>
      <h2 mat-dialog-title>{{ donnees.jalon ? 'Modifier le jalon' : 'Nouveau jalon' }}</h2>
      <mat-dialog-content class="contenu">
        <mat-form-field class="pleine">
          <mat-label>Nom</mat-label>
          <input matInput formControlName="nom" aria-label="Nom" autocomplete="off" />
          @if (message(form.controls.nom); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Date</mat-label>
          <input matInput type="date" formControlName="date" aria-label="Date" />
          @if (message(form.controls.date); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Statut</mat-label>
          <select matNativeControl formControlName="statut" aria-label="Statut">
            @for (s of statuts; track s.valeur) { <option [value]="s.valeur">{{ s.libelle }}</option> }
          </select>
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" (click)="annuler()">Annuler</button>
        <button matButton="filled" type="submit">Enregistrer</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .contenu {
      display: grid; grid-template-columns: 1fr 1fr; column-gap: var(--pl-espace-4);
      min-width: min(480px, 80vw); padding-top: var(--pl-espace-2) !important;
    }
    .pleine { grid-column: 1 / -1; }
  `,
})
export class JalonFormulaire {
  protected readonly donnees = inject<DonneesJalonFormulaire>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<JalonFormulaire, Jalon>>(MatDialogRef);
  private readonly jalonService = inject(JalonService);
  private readonly notifications = inject(NotificationService);

  protected readonly statuts = STATUTS;
  private readonly enCours = signal(false);

  protected readonly form = new FormGroup({
    nom: new FormControl('', { nonNullable: true, validators: [(c) => this.validerNom(c)] }),
    date: new FormControl('', { nonNullable: true, validators: [(c) => this.validerDate(c)] }),
    statut: new FormControl<StatutJalon>('a_venir', { nonNullable: true }),
  });

  constructor() {
    const j = this.donnees.jalon;
    if (j) this.form.setValue({ nom: j.nom, date: j.date, statut: j.statut });
  }

  protected message(champ: AbstractControl): string | null {
    const code = Object.keys(champ.errors ?? {})[0];
    return code ? MESSAGES[code] : null;
  }

  protected annuler(): void {
    this.dialogRef.close();
  }

  protected enregistrer(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enCours()) return;
    const v = this.form.getRawValue();
    const donnees: Omit<Jalon, 'id'> = {
      projetId: this.donnees.projet.id, nom: v.nom.trim(), date: v.date, statut: v.statut,
    };
    this.enCours.set(true);
    const existant = this.donnees.jalon;
    const appel = existant
      ? this.jalonService.update({ ...donnees, id: existant.id })
      : this.jalonService.create(donnees);
    appel.subscribe({
      next: (jalon) => {
        this.notifications.succes('Jalon enregistré.');
        this.dialogRef.close(jalon);
      },
      error: () => {
        this.enCours.set(false);
        this.notifications.erreur();
      },
    });
  }

  private validerNom(c: AbstractControl<string>): ValidationErrors | null {
    const nom = c.value ?? '';
    if (nom.trim() === '') return { requis: true };
    return nom.length > LONGUEUR_NOM_MAX ? { longueurNom: true } : null;
  }

  private validerDate(c: AbstractControl<string>): ValidationErrors | null {
    return (c.value ?? '') === '' ? { requis: true } : null;
  }
}
