import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { LONGUEUR_NOM_MAX, PALETTE_PROJETS } from '../../../../../core/domain/constantes';
import { Phase, Projet } from '../../../../../core/domain/projet.model';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { NOMS_COULEURS } from '../../../projet.format';
import { phaseHorsProjet } from './plan.regles';

export interface DonneesPhaseFormulaire {
  /** Phase à modifier, `null` pour une création. */
  phase: Phase | null;
  projet: Projet;
}

const MESSAGES: Record<string, string> = {
  requis: 'Ce champ est obligatoire.',
  longueurNom: `Saisissez au plus ${LONGUEUR_NOM_MAX} caractères.`,
  dates: 'La date de fin doit être postérieure ou égale à la date de début.',
  negatif: 'Saisissez une valeur positive ou nulle.',
};

/** Dialogue de création et de modification d'une phase (F13-C1, F13-C2). */
@Component({
  selector: 'app-phase-formulaire',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="enregistrer()" novalidate>
      <h2 mat-dialog-title>{{ donnees.phase ? 'Modifier la phase' : 'Nouvelle phase' }}</h2>
      <mat-dialog-content class="contenu">
        <mat-form-field class="pleine">
          <mat-label>Nom</mat-label>
          <input matInput formControlName="nom" aria-label="Nom" autocomplete="off" />
          @if (message(form.controls.nom); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Date de début</mat-label>
          <input matInput type="date" formControlName="dateDebut" aria-label="Date de début" />
          @if (message(form.controls.dateDebut); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Date de fin</mat-label>
          <input matInput type="date" formControlName="dateFin" aria-label="Date de fin" />
          @if (message(form.controls.dateFin); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        @if (horsProjet()) {
          <p class="avertissement pleine" role="status">
            <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">warning</mat-icon>
            Cette phase sort des dates du projet.
          </p>
        }

        <mat-form-field class="pleine">
          <mat-label>Budget en heures</mat-label>
          <input matInput type="number" min="0" step="any" formControlName="budgetHeures" aria-label="Budget en heures" />
          <span matTextSuffix>h</span>
          @if (message(form.controls.budgetHeures); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <fieldset class="pleine couleurs">
          <legend>Couleur</legend>
          <div class="palette">
            @for (c of palette; track c; let i = $index) {
              <button
                type="button"
                class="echantillon"
                [attr.data-couleur]="c"
                [attr.aria-label]="nomsCouleurs[i]"
                [attr.aria-pressed]="couleur() === c"
                [class.choisie]="couleur() === c"
                [style.background-color]="c"
                (click)="form.controls.couleur.setValue(c)"
              >
                @if (couleur() === c) {
                  <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">check</mat-icon>
                }
              </button>
            }
          </div>
        </fieldset>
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
      min-width: min(520px, 80vw); padding-top: var(--pl-espace-2) !important;
    }
    .pleine { grid-column: 1 / -1; }
    .avertissement {
      display: flex; align-items: center; gap: var(--pl-espace-2); margin: 0 0 var(--pl-espace-3);
      padding: var(--pl-espace-2) var(--pl-espace-3); border-radius: var(--pl-rayon-s);
      background: var(--pl-sous-utilisation-fond); color: var(--pl-sous-utilisation);
    }
    .avertissement mat-icon { flex: none; width: 18px; height: 18px; font-size: 18px; }
    .couleurs { border: 0; margin: 0 0 var(--pl-espace-2); padding: 0; }
    .couleurs legend { padding: 0 0 var(--pl-espace-2); font: var(--mat-sys-label-large); color: var(--pl-encre-2); }
    .palette { display: grid; grid-template-columns: repeat(12, 1fr); gap: var(--pl-espace-2); }
    .echantillon {
      display: grid; place-items: center; width: 100%; aspect-ratio: 1; padding: 0; cursor: pointer;
      border: 1px solid rgb(0 0 0 / 0.18); border-radius: var(--pl-rayon-s);
    }
    .echantillon.choisie { outline: 2px solid var(--pl-encre); outline-offset: 2px; }
    .echantillon mat-icon { width: 18px; height: 18px; font-size: 18px; color: var(--pl-texte-clair); }
    .echantillon[data-couleur='#F0746E'] mat-icon, .echantillon[data-couleur='#F2B632'] mat-icon,
    .echantillon[data-couleur='#7CC6A4'] mat-icon, .echantillon[data-couleur='#6FB1F0'] mat-icon,
    .echantillon[data-couleur='#B9A0F0'] mat-icon { color: var(--pl-texte-sombre); }
  `,
})
export class PhaseFormulaire {
  protected readonly donnees = inject<DonneesPhaseFormulaire>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<PhaseFormulaire, Phase>>(MatDialogRef);
  private readonly phaseService = inject(PhaseService);
  private readonly notifications = inject(NotificationService);

  protected readonly palette = PALETTE_PROJETS;
  protected readonly nomsCouleurs = NOMS_COULEURS;
  private readonly enCours = signal(false);

  protected readonly form = new FormGroup({
    nom: new FormControl('', { nonNullable: true, validators: [(c) => this.validerNom(c)] }),
    dateDebut: new FormControl('', { nonNullable: true, validators: [(c) => this.validerRequis(c)] }),
    dateFin: new FormControl('', { nonNullable: true, validators: [(c) => this.validerDateFin(c)] }),
    budgetHeures: new FormControl<number | null>(null, { validators: [(c) => this.validerBudget(c)] }),
    couleur: new FormControl(this.donnees.phase?.couleur ?? this.donnees.projet.couleur, { nonNullable: true }),
  });

  private readonly valeurs = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  protected readonly couleur = computed(() => this.valeurs().couleur);
  protected readonly horsProjet = computed(() => {
    const { dateDebut, dateFin } = this.valeurs();
    return !!dateDebut && !!dateFin && phaseHorsProjet({ dateDebut, dateFin }, this.donnees.projet);
  });

  constructor() {
    const p = this.donnees.phase;
    if (p) {
      this.form.setValue({
        nom: p.nom, dateDebut: p.dateDebut, dateFin: p.dateFin, budgetHeures: p.budgetHeures, couleur: p.couleur,
      });
    }
    this.form.controls.dateDebut.valueChanges.subscribe(() => this.form.controls.dateFin.updateValueAndValidity());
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
    const donnees: Omit<Phase, 'id'> = {
      projetId: this.donnees.projet.id, nom: v.nom.trim(), dateDebut: v.dateDebut, dateFin: v.dateFin,
      couleur: v.couleur, budgetHeures: v.budgetHeures,
    };
    this.enCours.set(true);
    const existante = this.donnees.phase;
    const appel = existante
      ? this.phaseService.update({ ...donnees, id: existante.id })
      : this.phaseService.create(donnees);
    appel.subscribe({
      next: (phase) => {
        this.notifications.succes('Phase enregistrée.');
        this.dialogRef.close(phase);
      },
      error: () => {
        this.enCours.set(false);
        this.notifications.erreur();
      },
    });
  }

  private validerRequis(c: AbstractControl<string>): ValidationErrors | null {
    return (c.value ?? '') === '' ? { requis: true } : null;
  }

  private validerNom(c: AbstractControl<string>): ValidationErrors | null {
    const nom = c.value ?? '';
    if (nom.trim() === '') return { requis: true };
    return nom.length > LONGUEUR_NOM_MAX ? { longueurNom: true } : null;
  }

  private validerDateFin(c: AbstractControl<string>): ValidationErrors | null {
    const fin = c.value ?? '';
    if (fin === '') return { requis: true };
    const debut = c.parent?.get('dateDebut')?.value ?? '';
    return debut === '' || fin >= debut ? null : { dates: true };
  }

  private validerBudget(c: AbstractControl<number | null>): ValidationErrors | null {
    return c.value !== null && c.value < 0 ? { negatif: true } : null;
  }
}
