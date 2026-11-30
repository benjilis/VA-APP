import { ficheDe } from '../../core/auth/droits';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { filter, map, startWith, take } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { HEURES_AFFECTATION_MIN } from '../../core/domain/constantes';
import { Conge, TypeConge } from '../../core/domain/planning.model';
import { NotificationService } from '../../core/notifications/notification.service';
import { CongeService } from '../../core/services/conge.service';
import { ParametresService } from '../../core/services/parametres.service';
import { DroitsService } from '../../core/auth/droits.service';
import { PersonneService } from '../../core/services/personne.service';
import { versIso } from '../../core/utils/dates';
import { chevaucheUnCongeExistant, contientUnJourOuvre } from './conges.regles';

export interface DonneesCongeFormulaire {
  /** null pour une création. */
  conge: Conge | null;
  /** Préremplissage depuis le planning (F17-C5). */
  personneId?: Id;
  date?: IsoDate;
}

export const LIBELLES_TYPE_CONGE: Record<TypeConge, string> = {
  conges_payes: 'Congés payés',
  maladie: 'Maladie',
  autre: 'Autre',
};

const MSG_FIN_AVANT_DEBUT = 'La date de fin doit être postérieure ou égale à la date de début.';
const MSG_CHEVAUCHEMENT = 'Un congé existe déjà sur cette période.';
const MSG_AUCUN_JOUR_OUVRE = 'Cette période ne contient aucun jour ouvré.';

const nombreFr = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** Dialogue de saisie d'un congé (F17-C2 à F17-C5). Crée ou modifie lui-même via CongeService. */
@Component({
  selector: 'app-conge-formulaire',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ donnees.conge ? 'Modifier le congé' : 'Nouveau congé' }}</h2>
    <form [formGroup]="form" (ngSubmit)="enregistrer()" novalidate>
      <mat-dialog-content class="contenu">
        <mat-form-field class="pleine">
          <mat-label>Personne</mat-label>
          <mat-select formControlName="personneId" required>
            @for (p of personnes(); track p.id) {
              <mat-option [value]="p.id">{{ p.nom }}</mat-option>
            }
          </mat-select>
          <mat-error>Choisissez une personne.</mat-error>
        </mat-form-field>

        <mat-form-field class="pleine">
          <mat-label>Type</mat-label>
          <mat-select formControlName="type">
            @for (t of types; track t.valeur) {
              <mat-option [value]="t.valeur">{{ t.libelle }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <div class="dates">
          <mat-form-field>
            <mat-label>Début</mat-label>
            <input matInput type="date" formControlName="dateDebut" required />
            <mat-error>Saisissez une date de début.</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Fin</mat-label>
            <input matInput type="date" formControlName="dateFin" required />
            <mat-error>Saisissez une date de fin.</mat-error>
          </mat-form-field>
        </div>

        <mat-checkbox formControlName="journeeEntiere">Journée entière</mat-checkbox>
        @if (!journeeEntiere()) {
          <mat-form-field class="pleine heures">
            <mat-label>Heures par jour</mat-label>
            <input matInput type="number" step="0.25" formControlName="heuresParJour" />
            <mat-hint>{{ aideHeures() }}</mat-hint>
            <mat-error>{{ aideHeures() }}</mat-error>
          </mat-form-field>
        }

        <mat-form-field class="pleine">
          <mat-label>Note</mat-label>
          <textarea matInput rows="2" formControlName="note"></textarea>
          <mat-hint>Facultatif</mat-hint>
        </mat-form-field>

        @if (erreurGlobale(); as message) {
          <p class="erreur-globale" role="alert">{{ message }}</p>
        }
      </mat-dialog-content>

      <mat-dialog-actions align="end">
        <button matButton type="button" (click)="annuler()">Annuler</button>
        <button matButton="filled" type="submit">Enregistrer</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .contenu { display: flex; flex-direction: column; gap: 4px; min-width: 440px; }
    .pleine { width: 100%; }
    .dates { display: grid; grid-template-columns: 1fr 1fr; column-gap: 16px; }
    .heures { margin-top: 8px; }
    .erreur-globale { margin: 4px 0 0; color: var(--pl-surcharge); font-weight: 500; }
  `,
})
export class CongeFormulaire {
  protected readonly donnees = inject<DonneesCongeFormulaire>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<CongeFormulaire, Conge>>(MatDialogRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly service = inject(CongeService);
  private readonly personneService = inject(PersonneService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly droits = inject(DroitsService);

  protected readonly types = (Object.keys(LIBELLES_TYPE_CONGE) as TypeConge[]).map((valeur) => ({
    valeur,
    libelle: LIBELLES_TYPE_CONGE[valeur],
  }));

  private readonly toutesPersonnes = toSignal(this.personneService.watchAll(), { initialValue: [] });
  private readonly conges = toSignal(this.service.watchAll(), { initialValue: [] });
  private readonly parametres = toSignal(inject(ParametresService).watch(), { initialValue: null });

  protected readonly form = new FormGroup({
    personneId: new FormControl<Id | null>(null, { validators: [Validators.required] }),
    type: new FormControl<TypeConge>('conges_payes', { nonNullable: true }),
    dateDebut: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    dateFin: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    journeeEntiere: new FormControl(true, { nonNullable: true }),
    heuresParJour: new FormControl<number | null>(null, {
      validators: [(c: AbstractControl): ValidationErrors | null => this.verifierHeures(c.value)],
    }),
    note: new FormControl('', { nonNullable: true }),
  });

  protected readonly journeeEntiere = toSignal(this.form.controls.journeeEntiere.valueChanges.pipe(startWith(true)), {
    initialValue: true,
  });
  private readonly personneId = toSignal(this.form.controls.personneId.valueChanges.pipe(startWith(null)), { initialValue: null });

  /** Personnes proposées : non archivées, plus la personne du congé modifié. */
  protected readonly personnes = computed(() =>
    this.toutesPersonnes().filter((p) => !p.archive || p.id === this.donnees.conge?.personneId),
  );
  private readonly personneChoisie = computed(() => this.toutesPersonnes().find((p) => p.id === this.personneId()));
  protected readonly aideHeures = computed(() => {
    const max = this.personneChoisie()?.heuresParJour;
    const borne = max === undefined ? '' : ` et ${nombreFr(max)}`;
    return `Saisissez une valeur entre ${nombreFr(HEURES_AFFECTATION_MIN)}${borne} h.`;
  });
  protected readonly erreurGlobale = signal<string | null>(null);
  private readonly enCours = signal(false);

  constructor() {
    const { conge, personneId, date } = this.donnees;
    if (conge) {
      this.form.patchValue({
        personneId: conge.personneId, type: conge.type, dateDebut: conge.dateDebut, dateFin: conge.dateFin,
        journeeEntiere: conge.heuresParJour === null, heuresParJour: conge.heuresParJour, note: conge.note,
      });
    } else {
      const debut = date ?? versIso(new Date());
      this.form.patchValue({ personneId: personneId ?? null, dateDebut: debut, dateFin: debut });
      if (!personneId) this.choisirPersonneConnectee();
    }
    this.form.controls.personneId.valueChanges.subscribe(() => this.form.controls.heuresParJour.updateValueAndValidity());
    this.form.controls.journeeEntiere.valueChanges.subscribe(() => this.form.controls.heuresParJour.updateValueAndValidity());
    this.form.valueChanges.subscribe(() => this.erreurGlobale.set(null));
    this.verrouillerSurMoi();
  }

  /** F24-C6 : sans droit de saisir pour autrui, la personne est fixée sur soi-même (champ désactivé). */
  private verrouillerSurMoi(): void {
    effect(() => {
      const moi = this.droits.moi();
      const control = this.form.controls.personneId;
      if (this.droits.peut('saisir_pour_autrui') || !moi) {
        if (control.disabled) control.enable();
        return;
      }
      if (control.value !== moi.id) control.setValue(moi.id);
      if (control.enabled) control.disable();
    });
  }

  /** Personne par défaut : la fiche de l'utilisateur connecté (ficheDe : compte en mode api, e-mail en mode mocks). */
  private choisirPersonneConnectee(): void {
    const user = this.auth.user();
    if (!user) return;
    this.personneService
      .watchAll()
      .pipe(
        map((liste) => {
          const moi = ficheDe(user, liste);
          return moi && !moi.archive ? moi : undefined;
        }),
        filter((moi) => moi !== undefined),
        take(1),
        takeUntilDestroyed(),
      )
      .subscribe((moi) => {
        if (this.form.controls.personneId.value === null) this.form.controls.personneId.setValue(moi.id);
      });
  }

  private verifierHeures(valeur: number | null): ValidationErrors | null {
    if (this.form?.controls.journeeEntiere.value !== false) return null;
    const max = this.personneChoisie()?.heuresParJour;
    if (valeur === null || Number.isNaN(valeur) || valeur < HEURES_AFFECTATION_MIN) return { heures: true };
    return max !== undefined && valeur > max ? { heures: true } : null;
  }

  protected annuler(): void {
    this.ref.close();
  }

  protected enregistrer(): void {
    this.form.controls.heuresParJour.updateValueAndValidity();
    this.form.markAllAsTouched();
    this.cdr.detectChanges();
    if (this.form.invalid || this.enCours()) return;

    const v = this.form.getRawValue();
    const periode = { id: this.donnees.conge?.id, personneId: v.personneId as Id, dateDebut: v.dateDebut, dateFin: v.dateFin };
    const parametres = this.parametres();
    let erreur: string | null = null;
    if (v.dateFin < v.dateDebut) erreur = MSG_FIN_AVANT_DEBUT;
    else if (parametres && !contientUnJourOuvre(v.dateDebut, v.dateFin, parametres)) erreur = MSG_AUCUN_JOUR_OUVRE;
    else if (chevaucheUnCongeExistant(periode, this.conges())) erreur = MSG_CHEVAUCHEMENT;
    if (erreur) {
      this.erreurGlobale.set(erreur);
      return;
    }

    const champs = {
      personneId: periode.personneId, type: v.type, dateDebut: v.dateDebut, dateFin: v.dateFin,
      heuresParJour: v.journeeEntiere ? null : v.heuresParJour, note: v.note.trim(),
    };
    const existant = this.donnees.conge;
    this.enCours.set(true);
    const appel = existant
      ? this.service.update({ ...existant, ...champs })
      : this.service.create({ ...champs, statut: 'en_attente', motifRefus: null });
    appel.subscribe({
      next: (conge) => {
        this.notifications.succes('Congé enregistré.');
        this.ref.close(conge);
      },
      error: () => {
        this.enCours.set(false);
        this.notifications.erreur();
      },
    });
  }
}
