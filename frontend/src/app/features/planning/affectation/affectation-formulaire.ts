import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ErrorStateMatcher } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { forkJoin, startWith } from 'rxjs';
import { ContexteCapacite, heuresAffectation } from '../../../core/capacity';
import { Id, IsoDate } from '../../../core/domain/commun.model';
import {
  HEURES_AFFECTATION_MAX,
  HEURES_JOUR_DEFAUT,
  LONGUEUR_NOM_MAX,
  LONGUEUR_NOTE_MAX,
} from '../../../core/domain/constantes';
import { Parametres } from '../../../core/domain/parametres.model';
import { Personne } from '../../../core/domain/personne.model';
import { Affectation, Conge, StatutAffectation } from '../../../core/domain/planning.model';
import { Phase, Projet, Tache } from '../../../core/domain/projet.model';
import { JourFerie } from '../../../core/domain/referentiel.model';
import { NotificationService } from '../../../core/notifications/notification.service';
import { AffectationService } from '../../../core/services/affectation.service';
import { CongeService } from '../../../core/services/conge.service';
import { JourFerieService } from '../../../core/services/jour-ferie.service';
import { ParametresService } from '../../../core/services/parametres.service';
import { PersonneService } from '../../../core/services/personne.service';
import { PhaseService } from '../../../core/services/phase.service';
import { ProjetService } from '../../../core/services/projet.service';
import { TacheService } from '../../../core/services/tache.service';
import { formatFr } from '../../../core/utils/dates';
import { injecterDroits } from '../../../core/auth/injecter-droits';
import { confirmer } from '../../../shared/ui/confirmation-dialog';
import {
  BrouillonAffectation,
  datesValides,
  heuresValides,
  joursEnSurallocation,
  sortDesDatesDuProjet,
  statutParDefaut,
} from './affectation.regles';

export interface DonneesFormulaireAffectation {
  affectation: Affectation | null; // null = création
  personneId?: Id;
  date?: IsoDate;
  projetId?: Id; // préremplissage
}
export type ResultatFormulaireAffectation =
  | { action: 'enregistree'; affectation: Affectation }
  | { action: 'supprimee'; id: Id }
  | undefined; // annulé

interface Referentiels {
  personnes: Personne[];
  projets: Projet[];
  phases: Phase[];
  taches: Tache[];
  affectations: Affectation[];
  conges: Conge[];
  joursFeries: JourFerie[];
  parametres: Parametres;
}

type Cle = 'personne' | 'projet' | 'dateDebut' | 'dateFin' | 'heures' | 'tache' | 'note';

const OBLIGATOIRE = 'Ce champ est obligatoire.';
const MSG_HEURES = `Saisissez une valeur entre 0,25 et ${HEURES_AFFECTATION_MAX} heures.`;
const MSG_DATES = 'La date de fin doit être postérieure ou égale à la date de début.';

@Component({
  selector: 'app-affectation-formulaire',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule, DecimalPipe],
  styleUrl: './affectation-formulaire.scss',
  template: `
    <h2 mat-dialog-title>{{ modification ? 'Modifier l’affectation' : 'Nouvelle affectation' }}</h2>
    @if (ref(); as r) {
      <form [formGroup]="form" (ngSubmit)="enregistrer()" novalidate>
        <mat-dialog-content class="corps">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Personne</mat-label>
            <select matNativeControl formControlName="personneId" [errorStateMatcher]="matcher.personne">
              <option value=""></option>
              @for (p of personnesProposees(); track p.id) {
                <option [value]="p.id">{{ p.nom }}</option>
              }
            </select>
            <mat-error>{{ erreurs().personne }}</mat-error>
          </mat-form-field>

          <div class="ligne">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Projet</mat-label>
              <select matNativeControl formControlName="projetId" [errorStateMatcher]="matcher.projet">
                <option value=""></option>
                @for (p of projetsProposes(); track p.id) {
                  <option [value]="p.id">{{ p.nom }}</option>
                }
              </select>
              <mat-error>{{ erreurs().projet }}</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Phase</mat-label>
              <select matNativeControl formControlName="phaseId">
                <option value=""></option>
                @for (p of phasesDuProjet(); track p.id) {
                  <option [value]="p.id">{{ p.nom }}</option>
                }
              </select>
            </mat-form-field>
          </div>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Tâche</mat-label>
            <input matNativeControl type="text" formControlName="tache" list="affectation-taches" autocomplete="off"
              [errorStateMatcher]="matcher.tache" />
            <datalist id="affectation-taches">
              @for (t of tachesDuProjet(); track t.id) {
                <option [value]="t.nom"></option>
              }
            </datalist>
            <mat-error>{{ erreurs().tache }}</mat-error>
          </mat-form-field>

          <div class="ligne">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Date de début</mat-label>
              <input matNativeControl type="date" formControlName="dateDebut" [errorStateMatcher]="matcher.dateDebut" />
              <mat-error>{{ erreurs().dateDebut }}</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Date de fin</mat-label>
              <input matNativeControl type="date" formControlName="dateFin" [errorStateMatcher]="matcher.dateFin" />
              <mat-error>{{ erreurs().dateFin }}</mat-error>
            </mat-form-field>
          </div>

          <div class="ligne">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Heures par jour</mat-label>
              <input matNativeControl type="number" formControlName="heuresParJour" step="0.25" inputmode="decimal"
                [errorStateMatcher]="matcher.heures" />
              <mat-error>{{ erreurs().heures }}</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Statut</mat-label>
              <select matNativeControl formControlName="statut">
                <option value="confirmee">Confirmée</option>
                <option value="provisoire">Provisoire</option>
              </select>
            </mat-form-field>
          </div>

          <div class="recap">
            <span class="recap-libelle">Total sur la période</span>
            <strong class="recap-valeur" data-testid="total-heures">
              @if (total() !== null) {
                {{ total() | number: '1.0-2' }} h
              } @else {
                —
              }
            </strong>
          </div>
          @if (messageSurallocation(); as m) {
            <div class="avertissement surallocation" role="status">
              <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">warning</mat-icon>
              <p data-testid="avertissement-surallocation">{{ m }}</p>
            </div>
          }
          @if (horsProjet()) {
            <div class="avertissement hors-projet" role="status">
              <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">event_busy</mat-icon>
              <p data-testid="avertissement-hors-projet">Cette affectation sort des dates du projet.</p>
            </div>
          }

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Note</mat-label>
            <textarea matNativeControl rows="3" formControlName="note" [errorStateMatcher]="matcher.note"></textarea>
            <mat-error>{{ erreurs().note }}</mat-error>
          </mat-form-field>
        </mat-dialog-content>

        <mat-dialog-actions class="actions">
          @if (modification) {
            <button matButton type="button" class="supprimer" (click)="supprimer()">Supprimer</button>
          }
          <span class="espace"></span>
          <button matButton type="button" [mat-dialog-close]="undefined">Annuler</button>
          <button matButton="filled" type="submit">Enregistrer</button>
        </mat-dialog-actions>
      </form>
    }
  `,
})
export class AffectationFormulaire {
  private readonly donnees = inject<DonneesFormulaireAffectation>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<AffectationFormulaire, ResultatFormulaireAffectation>>(MatDialogRef);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly affectationService = inject(AffectationService);

  protected readonly modification = this.donnees.affectation !== null;
  private readonly existante = this.donnees.affectation;

  protected readonly form = new FormGroup({
    personneId: new FormControl('', { nonNullable: true }),
    projetId: new FormControl('', { nonNullable: true }),
    phaseId: new FormControl('', { nonNullable: true }),
    tache: new FormControl('', { nonNullable: true }),
    dateDebut: new FormControl('', { nonNullable: true }),
    dateFin: new FormControl('', { nonNullable: true }),
    heuresParJour: new FormControl<number | null>(HEURES_JOUR_DEFAUT),
    statut: new FormControl<StatutAffectation>('confirmee', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true }),
  });

  private readonly valeurs = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });
  protected readonly ref = signal<Referentiels | null>(null);
  private readonly soumis = signal(false);
  private readonly envoiEnCours = signal(false);

  protected readonly matcher: Record<Cle, ErrorStateMatcher> = {
    personne: this.matcherPour('personne'),
    projet: this.matcherPour('projet'),
    dateDebut: this.matcherPour('dateDebut'),
    dateFin: this.matcherPour('dateFin'),
    heures: this.matcherPour('heures'),
    tache: this.matcherPour('tache'),
    note: this.matcherPour('note'),
  };

  protected readonly personnesProposees = computed(() => {
    const courante = this.existante?.personneId;
    return (this.ref()?.personnes ?? []).filter((p) => !p.archive || p.id === courante);
  });
  private readonly droits = injecterDroits();
  /** F24 : seuls les projets non archivés que l'utilisateur peut modifier (le projet d'une affectation existante reste visible). */
  protected readonly projetsProposes = computed(() =>
    (this.ref()?.projets ?? []).filter((p) => !this.droits || p.id === this.existante?.projetId || this.droits.modifierProjet(p)),
  );
  private readonly projet = computed(() => this.ref()?.projets.find((p) => p.id === this.valeurs().projetId));
  protected readonly phasesDuProjet = computed(() => {
    const id = this.valeurs().projetId;
    return (this.ref()?.phases ?? []).filter((p) => p.projetId === id);
  });
  protected readonly tachesDuProjet = computed(() => {
    const id = this.valeurs().projetId;
    return (this.ref()?.taches ?? []).filter((t) => t.projetId === id);
  });

  protected readonly erreurs = computed<Record<Cle, string | null>>(() => {
    const v = this.valeurs();
    const heures = v.heuresParJour;
    return {
      personne: v.personneId ? null : OBLIGATOIRE,
      projet: v.projetId ? null : OBLIGATOIRE,
      dateDebut: v.dateDebut ? null : OBLIGATOIRE,
      dateFin: !v.dateFin ? OBLIGATOIRE : v.dateDebut && !datesValides(v.dateDebut, v.dateFin) ? MSG_DATES : null,
      heures: heures === null || heures === undefined ? OBLIGATOIRE : heuresValides(heures) ? null : MSG_HEURES,
      tache: (v.tache ?? '').trim().length > LONGUEUR_NOM_MAX ? `${LONGUEUR_NOM_MAX} caractères maximum.` : null,
      note: (v.note ?? '').length > LONGUEUR_NOTE_MAX ? `${LONGUEUR_NOTE_MAX} caractères maximum.` : null,
    };
  });

  /** Brouillon calculable seulement quand personne, dates et heures sont valides. */
  private readonly brouillon = computed<{ b: BrouillonAffectation; personne: Personne } | null>(() => {
    const v = this.valeurs();
    const personne = this.ref()?.personnes.find((p) => p.id === v.personneId);
    const heures = v.heuresParJour;
    if (!personne || !v.dateDebut || !v.dateFin || !datesValides(v.dateDebut, v.dateFin)) return null;
    if (heures === null || heures === undefined || !heuresValides(heures)) return null;
    return {
      personne,
      b: {
        id: this.existante?.id, personneId: personne.id, dateDebut: v.dateDebut, dateFin: v.dateFin,
        heuresParJour: heures, statut: v.statut ?? 'confirmee',
      },
    };
  });

  protected readonly total = computed(() => {
    const d = this.brouillon();
    const ctx = this.contexte();
    if (!d || !ctx) return null;
    const a: Affectation = {
      id: d.b.id ?? '', personneId: d.b.personneId, projetId: '', phaseId: null, tacheId: null, libelle: null,
      dateDebut: d.b.dateDebut, dateFin: d.b.dateFin, heuresParJour: d.b.heuresParJour, statut: d.b.statut, note: '',
    };
    return heuresAffectation(a, d.personne, ctx);
  });

  protected readonly messageSurallocation = computed(() => {
    const d = this.brouillon();
    const ctx = this.contexte();
    if (!d || !ctx) return null;
    const jours = joursEnSurallocation(d.b, d.personne, ctx);
    return jours.length ? `Cette affectation met ${d.personne.nom} en surallocation le ${formatFr(jours[0])}.` : null;
  });

  protected readonly horsProjet = computed(() => {
    const projet = this.projet();
    const v = this.valeurs();
    if (!projet || !v.dateDebut || !v.dateFin) return false;
    return sortDesDatesDuProjet({ dateDebut: v.dateDebut, dateFin: v.dateFin }, projet);
  });

  constructor() {
    this.remplirDepuisDonnees();
    this.form.controls.projetId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      this.form.controls.phaseId.setValue('');
      const projet = this.ref()?.projets.find((p) => p.id === id);
      if (projet && !this.modification) this.form.controls.statut.setValue(statutParDefaut(projet));
    });
    forkJoin({
      personnes: inject(PersonneService).list(),
      projets: inject(ProjetService).list(),
      phases: inject(PhaseService).list(),
      taches: inject(TacheService).list(),
      affectations: this.affectationService.list(),
      conges: inject(CongeService).list(),
      joursFeries: inject(JourFerieService).list(),
      parametres: inject(ParametresService).get(),
    })
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (r) => {
          this.ref.set({ ...r, projets: r.projets.filter((p) => p.statut !== 'archive' || p.id === this.existante?.projetId) });
          this.appliquerStatutInitial();
          this.initialiserTache();
        },
        error: () => this.notifications.erreur(),
      });
  }

  private contexte(): ContexteCapacite | null {
    const r = this.ref();
    return r ? { parametres: r.parametres, joursFeries: r.joursFeries, conges: r.conges, affectations: r.affectations } : null;
  }

  private matcherPour(cle: Cle): ErrorStateMatcher {
    return { isErrorState: () => this.soumis() && this.erreurs()[cle] !== null };
  }

  private remplirDepuisDonnees(): void {
    const a = this.existante;
    if (a) {
      this.form.setValue({
        personneId: a.personneId, projetId: a.projetId, phaseId: a.phaseId ?? '', tache: a.libelle ?? '',
        dateDebut: a.dateDebut, dateFin: a.dateFin, heuresParJour: a.heuresParJour, statut: a.statut, note: a.note,
      });
    } else {
      this.form.patchValue({
        personneId: this.donnees.personneId ?? '', projetId: this.donnees.projetId ?? '',
        dateDebut: this.donnees.date ?? '', dateFin: this.donnees.date ?? '',
      });
    }
  }

  private appliquerStatutInitial(): void {
    if (this.modification) return;
    const projet = this.projet();
    if (projet) this.form.controls.statut.setValue(statutParDefaut(projet));
  }

  /** En modification, une tâche liée s'affiche par son nom ; sinon le libellé libre est déjà en place. */
  private initialiserTache(): void {
    const a = this.existante;
    if (!a?.tacheId) return;
    const tache = this.ref()?.taches.find((t) => t.id === a.tacheId);
    if (tache) this.form.controls.tache.setValue(tache.nom);
  }

  protected enregistrer(): void {
    this.soumis.set(true);
    const ref = this.ref();
    if (!ref || Object.values(this.erreurs()).some((m) => m !== null) || this.envoiEnCours()) return;
    const v = this.form.getRawValue();
    const saisie = v.tache.trim();
    const tache = saisie ? ref.taches.find((t) => t.projetId === v.projetId && t.nom === saisie) : undefined;
    const donnees: Omit<Affectation, 'id'> = {
      personneId: v.personneId, projetId: v.projetId, phaseId: v.phaseId || null,
      tacheId: tache?.id ?? null, libelle: saisie && !tache ? saisie : null,
      dateDebut: v.dateDebut, dateFin: v.dateFin, heuresParJour: v.heuresParJour as number,
      statut: v.statut, note: v.note,
    };
    this.envoiEnCours.set(true);
    const appel = this.existante
      ? this.affectationService.update({ ...donnees, id: this.existante.id })
      : this.affectationService.create(donnees);
    appel.subscribe({
      next: (affectation) => {
        this.notifications.succes('Affectation enregistrée.');
        this.dialogRef.close({ action: 'enregistree', affectation });
      },
      error: () => {
        this.envoiEnCours.set(false);
        this.notifications.erreur();
      },
    });
  }

  protected supprimer(): void {
    const a = this.existante;
    if (!a) return;
    confirmer(this.dialog, 'Supprimer cette affectation ?', 'Supprimer').subscribe((ok) => {
      if (!ok) return;
      this.affectationService.delete(a.id).subscribe({
        next: () => {
          this.notifications.succes('Affectation supprimée.');
          this.dialogRef.close({ action: 'supprimee', id: a.id });
        },
        error: () => this.notifications.erreur(),
      });
    });
  }
}
