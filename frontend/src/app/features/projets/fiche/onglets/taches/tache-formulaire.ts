import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { defer } from 'rxjs';
import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { LONGUEUR_NOM_MAX } from '../../../../../core/domain/constantes';
import { Phase, StatutTache, Tache } from '../../../../../core/domain/projet.model';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { CascadeService } from '../gantt/cascade.service';
import { datesValides } from '../../../projet.regles';
import { LIBELLES_STATUT_TACHE, STATUTS_TACHE } from './taches.format';
import { creeUnCycle, heuresEstimeesValides, nomTacheValide, predecesseursPossibles } from './taches.regles';

export interface DonneesTacheFormulaire {
  /** Tâche à modifier, `null` pour une création. */
  tache: Tache | null;
  projetId: Id;
}

const MESSAGES: Record<string, string> = {
  requis: 'Ce champ est obligatoire.',
  longueurNom: `Saisissez au plus ${LONGUEUR_NOM_MAX} caractères.`,
  dates: 'La date de fin doit être postérieure ou égale à la date de début.',
  negatif: 'Saisissez un nombre d\'heures positif ou nul.',
  boucle: 'Cette dépendance créerait une boucle.',
};

/** Dialogue de création et de modification d'une tâche (F14-C2, F14-C4). */
@Component({
  selector: 'app-tache-formulaire',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="enregistrer()" novalidate>
      <h2 mat-dialog-title>{{ donnees.tache ? 'Modifier la tâche' : 'Nouvelle tâche' }}</h2>
      <mat-dialog-content class="contenu">
        <mat-form-field class="pleine">
          <mat-label>Nom</mat-label>
          <input matInput formControlName="nom" aria-label="Nom" autocomplete="off" />
          @if (message(form.controls.nom); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Phase</mat-label>
          <mat-select formControlName="phaseId" aria-label="Phase">
            <mat-option [value]="null">Aucune</mat-option>
            @for (p of phases(); track p.id) { <mat-option [value]="p.id">{{ p.nom }}</mat-option> }
          </mat-select>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Personne</mat-label>
          <mat-select formControlName="personneId" aria-label="Personne">
            <mat-option [value]="null">Personne non assignée</mat-option>
            @for (p of personnes(); track p.id) { <mat-option [value]="p.id">{{ p.nom }}</mat-option> }
          </mat-select>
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

        <mat-form-field>
          <mat-label>Heures estimées</mat-label>
          <input matInput type="number" min="0" step="any" formControlName="heuresEstimees" aria-label="Heures estimées" />
          <span matTextSuffix>h</span>
          @if (message(form.controls.heuresEstimees); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Statut</mat-label>
          <mat-select formControlName="statut" aria-label="Statut">
            @for (s of statuts; track s) { <mat-option [value]="s">{{ libellesStatut[s] }}</mat-option> }
          </mat-select>
        </mat-form-field>

        <mat-form-field class="pleine">
          <mat-label>Prédécesseurs</mat-label>
          <select matNativeControl multiple size="4" formControlName="predecesseurIds" aria-label="Prédécesseurs">
            @for (t of predecesseurs(); track t.id) { <option [value]="t.id">{{ t.nom }}</option> }
          </select>
          <mat-hint>Ctrl ou Cmd + clic pour en choisir plusieurs.</mat-hint>
          @if (message(form.controls.predecesseurIds); as m) { <mat-error>{{ m }}</mat-error> }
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
      min-width: min(560px, 80vw); padding-top: var(--pl-espace-2) !important;
    }
    .pleine { grid-column: 1 / -1; }
  `,
})
export class TacheFormulaire {
  protected readonly donnees = inject<DonneesTacheFormulaire>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<TacheFormulaire, Tache>>(MatDialogRef);
  private readonly tacheService = inject(TacheService);
  private readonly notifications = inject(NotificationService);
  private readonly cascade = inject(CascadeService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly taches = toSignal(this.tacheService.watchAll(), { initialValue: [] as Tache[] });
  private readonly toutesPhases = toSignal(inject(PhaseService).watchAll(), { initialValue: [] as Phase[] });
  private readonly toutesPersonnes = toSignal(inject(PersonneService).watchAll(), { initialValue: [] });
  private readonly idModifie: Id | null = this.donnees.tache?.id ?? null;
  private readonly enCours = signal(false);

  protected readonly statuts = STATUTS_TACHE;
  protected readonly libellesStatut = LIBELLES_STATUT_TACHE;

  protected readonly phases = computed(() => this.toutesPhases().filter((p) => p.projetId === this.donnees.projetId));
  /** Personnes non archivées, plus la personne déjà assignée si elle est archivée. */
  protected readonly personnes = computed(() =>
    this.toutesPersonnes().filter((p) => !p.archive || p.id === this.donnees.tache?.personneId),
  );
  protected readonly predecesseurs = computed(() =>
    predecesseursPossibles(this.idModifie, this.donnees.projetId, this.taches()),
  );

  protected readonly form = new FormGroup({
    nom: new FormControl('', { nonNullable: true, validators: [(c) => this.validerNom(c)] }),
    phaseId: new FormControl<Id | null>(null),
    personneId: new FormControl<Id | null>(null),
    dateDebut: new FormControl('', { nonNullable: true, validators: [(c) => this.validerDate(c)] }),
    dateFin: new FormControl('', { nonNullable: true, validators: [(c) => this.validerDateFin(c)] }),
    heuresEstimees: new FormControl<number | null>(0, { validators: [(c) => this.validerHeures(c)] }),
    statut: new FormControl<StatutTache>('a_faire', { nonNullable: true }),
    predecesseurIds: new FormControl<Id[]>([], { nonNullable: true, validators: [(c) => this.validerBoucle(c)] }),
  });

  constructor() {
    const t = this.donnees.tache;
    if (t) {
      this.form.setValue({
        nom: t.nom, phaseId: t.phaseId, personneId: t.personneId, dateDebut: t.dateDebut, dateFin: t.dateFin,
        heuresEstimees: t.heuresEstimees, statut: t.statut, predecesseurIds: t.predecesseurIds,
      });
    }
    this.form.controls.dateDebut.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.dateFin.updateValueAndValidity());
  }

  /** Texte d'erreur d'un champ (premier code d'erreur connu), `null` s'il n'y en a pas. */
  protected message(champ: AbstractControl): string | null {
    const code = Object.keys(champ.errors ?? {})[0];
    return code ? MESSAGES[code] : null;
  }

  protected annuler(): void {
    this.dialogRef.close();
  }

  protected enregistrer(): void {
    this.form.controls.predecesseurIds.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enCours()) return;
    const v = this.form.getRawValue();
    const donnees: Omit<Tache, 'id'> = {
      projetId: this.donnees.projetId, phaseId: v.phaseId, nom: v.nom.trim(), personneId: v.personneId,
      dateDebut: v.dateDebut, dateFin: v.dateFin, heuresEstimees: v.heuresEstimees ?? 0, statut: v.statut,
      predecesseurIds: v.predecesseurIds,
    };
    this.enCours.set(true);
    const existante = this.donnees.tache;
    const appel = existante
      ? defer(async () => {
          const miseAJour: Tache = { ...donnees, id: existante.id };
          await this.cascade.appliquer(existante, miseAJour);
          return miseAJour;
        })
      : this.tacheService.create(donnees);
    appel.subscribe({
      next: (tache) => {
        this.notifications.succes('Tâche enregistrée.');
        this.dialogRef.close(tache);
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
    return nomTacheValide(nom) ? null : { longueurNom: true };
  }

  private validerDate(c: AbstractControl<string>): ValidationErrors | null {
    return (c.value ?? '') === '' ? { requis: true } : null;
  }

  private validerDateFin(c: AbstractControl<string>): ValidationErrors | null {
    const fin: IsoDate = c.value ?? '';
    if (fin === '') return { requis: true };
    const debut: IsoDate = c.parent?.get('dateDebut')?.value ?? '';
    return debut === '' || datesValides(debut, fin) ? null : { dates: true };
  }

  private validerHeures(c: AbstractControl<number | null>): ValidationErrors | null {
    if (c.value === null) return { requis: true };
    return heuresEstimeesValides(c.value) ? null : { negatif: true };
  }

  private validerBoucle(c: AbstractControl<Id[]>): ValidationErrors | null {
    return creeUnCycle(this.idModifie ?? '', c.value ?? [], this.taches()) ? { boucle: true } : null;
  }
}
