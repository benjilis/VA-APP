import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Observable, defaultIfEmpty, forkJoin, map, of, switchMap } from 'rxjs';
import { injecterDroits } from '../../../core/auth/injecter-droits';
import { Id, IsoDate } from '../../../core/domain/commun.model';
import { LONGUEUR_NOM_MAX, LONGUEUR_NOTE_MAX, PALETTE_PROJETS } from '../../../core/domain/constantes';
import { ModeleProjet } from '../../../core/domain/modele.model';
import { Projet, StatutProjet, TypeBudget } from '../../../core/domain/projet.model';
import { NotificationService } from '../../../core/notifications/notification.service';
import { JalonService } from '../../../core/services/jalon.service';
import { ModeleService } from '../../../core/services/modele.service';
import { PersonneService } from '../../../core/services/personne.service';
import { PhaseService } from '../../../core/services/phase.service';
import { ProjetService } from '../../../core/services/projet.service';
import { TacheService } from '../../../core/services/tache.service';
import { ajouterJours } from '../../../core/utils/dates';
import { projetDepuisModele } from '../../modeles/modeles.regles';
import { LIBELLES_STATUT, NOMS_COULEURS, STATUTS } from '../projet.format';
import {
  budgetValide, datesValides, descriptionValide, nomProjetEnDouble, nomProjetValide,
} from '../projet.regles';

export interface DonneesProjetFormulaire {
  /** Projet à modifier, `null` pour une création. */
  projet: Projet | null;
}

const MESSAGES: Record<string, string> = {
  requis: 'Ce champ est obligatoire.',
  longueurNom: `Saisissez au plus ${LONGUEUR_NOM_MAX} caractères.`,
  longueurNote: `Saisissez au plus ${LONGUEUR_NOTE_MAX} caractères.`,
  double: 'Un projet porte déjà ce nom.',
  dates: 'La date de fin doit être postérieure ou égale à la date de début.',
  negatif: 'Saisissez un budget positif ou nul.',
};

const TYPES_BUDGET: { valeur: TypeBudget; libelle: string }[] = [
  { valeur: 'aucun', libelle: 'Aucun' },
  { valeur: 'heures', libelle: 'Heures' },
  { valeur: 'montant', libelle: 'Montant' },
];

const UNITES_BUDGET: Record<TypeBudget, string> = { aucun: '', heures: 'h', montant: '€' };

/** Dialogue de création et de modification d'un projet (F05-C3, F05-C5). */
@Component({
  selector: 'app-projet-formulaire',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule, MatFormFieldModule,
    MatIconModule, MatInputModule, MatSelectModule,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="enregistrer()" novalidate>
      <h2 mat-dialog-title>{{ donnees.projet ? 'Modifier le projet' : 'Nouveau projet' }}</h2>
      <mat-dialog-content class="contenu">
        @if (!donnees.projet) {
          <mat-form-field class="pleine">
            <mat-label>Partir d'un modèle</mat-label>
            <mat-select [formControl]="modeleChoisi" aria-label="Partir d'un modèle">
              <mat-option [value]="null">Aucun</mat-option>
              @for (m of modeles(); track m.id) { <mat-option [value]="m.id">{{ m.nom }}</mat-option> }
            </mat-select>
          </mat-form-field>
        }
        <mat-form-field class="pleine">
          <mat-label>Nom</mat-label>
          <input matInput formControlName="nom" aria-label="Nom" autocomplete="off" />
          @if (message(form.controls.nom); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Client</mat-label>
          <input matInput formControlName="client" aria-label="Client" autocomplete="off" />
          @if (message(form.controls.client); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Chef de projet</mat-label>
          <mat-select formControlName="chefDeProjetId" aria-label="Chef de projet">
            <mat-option [value]="null">Aucun</mat-option>
            @for (p of chefs(); track p.id) { <mat-option [value]="p.id">{{ p.nom }}</mat-option> }
          </mat-select>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Statut</mat-label>
          <mat-select formControlName="statut" aria-label="Statut">
            @for (s of statuts; track s) { <mat-option [value]="s">{{ libellesStatut[s] }}</mat-option> }
          </mat-select>
        </mat-form-field>

        <mat-checkbox formControlName="facturable" aria-label="Facturable" class="facturable">Facturable</mat-checkbox>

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
          <mat-label>Type de budget</mat-label>
          <mat-select formControlName="typeBudget" aria-label="Type de budget">
            @for (t of typesBudget; track t.valeur) { <mat-option [value]="t.valeur">{{ t.libelle }}</mat-option> }
          </mat-select>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Budget</mat-label>
          <input matInput type="number" min="0" step="any" formControlName="budget" aria-label="Budget" />
          <span matTextSuffix>{{ unite() }}</span>
          @if (message(form.controls.budget); as m) { <mat-error>{{ m }}</mat-error> }
        </mat-form-field>

        <mat-form-field class="pleine">
          <mat-label>Description</mat-label>
          <textarea matInput rows="3" formControlName="description" aria-label="Description"></textarea>
          @if (message(form.controls.description); as m) { <mat-error>{{ m }}</mat-error> }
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
                (click)="choisirCouleur(c)"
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
      min-width: min(560px, 80vw); padding-top: var(--pl-espace-2) !important;
    }
    .pleine { grid-column: 1 / -1; }
    .facturable { align-self: start; margin-top: var(--pl-espace-2); }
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
export class ProjetFormulaire {
  protected readonly donnees = inject<DonneesProjetFormulaire>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ProjetFormulaire, Projet>>(MatDialogRef);
  private readonly projetService = inject(ProjetService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly droits = injecterDroits();

  private readonly projets = toSignal(this.projetService.watchAll(), { initialValue: [] as Projet[] });
  private readonly personnes = toSignal(inject(PersonneService).watchAll(), { initialValue: [] });
  private readonly idModifie: Id | undefined = this.donnees.projet?.id;
  private readonly phaseService = inject(PhaseService);
  private readonly jalonService = inject(JalonService);
  private readonly tacheService = inject(TacheService);
  protected readonly modeles = toSignal(inject(ModeleService).watchAll(), { initialValue: [] as ModeleProjet[] });
  /** F29-C3 : modèle à appliquer à la création (hors du groupe : absent en modification). */
  protected readonly modeleChoisi = new FormControl<Id | null>(null);

  protected readonly statuts = STATUTS;
  protected readonly libellesStatut = LIBELLES_STATUT;
  protected readonly typesBudget = TYPES_BUDGET;
  protected readonly palette = PALETTE_PROJETS;
  protected readonly nomsCouleurs = NOMS_COULEURS;
  private readonly enCours = signal(false);

  /** Personnes proposées comme chef de projet : non archivées, plus le chef actuel s'il est archivé. */
  protected readonly chefs = computed(() =>
    this.personnes().filter((p) => !p.archive || p.id === this.donnees.projet?.chefDeProjetId),
  );

  protected readonly form = new FormGroup({
    nom: new FormControl('', { nonNullable: true, validators: [(c) => this.validerNom(c)] }),
    client: new FormControl('', { nonNullable: true, validators: [(c) => this.validerLongueurClient(c)] }),
    couleur: new FormControl(this.couleurInitiale(), { nonNullable: true }),
    chefDeProjetId: new FormControl<Id | null>(null),
    statut: new FormControl<StatutProjet>('provisoire', { nonNullable: true }),
    dateDebut: new FormControl('', { nonNullable: true, validators: [(c) => this.validerDate(c)] }),
    dateFin: new FormControl('', { nonNullable: true, validators: [(c) => this.validerDateFin(c)] }),
    typeBudget: new FormControl<TypeBudget>('aucun', { nonNullable: true }),
    budget: new FormControl<number | null>(0, { validators: [(c) => this.validerBudget(c)] }),
    facturable: new FormControl(true, { nonNullable: true }),
    description: new FormControl('', { nonNullable: true, validators: [(c) => this.validerDescription(c)] }),
  });

  protected readonly couleur = toSignal(this.form.controls.couleur.valueChanges, {
    initialValue: this.form.controls.couleur.value,
  });
  private readonly typeBudget = toSignal(this.form.controls.typeBudget.valueChanges, {
    initialValue: this.form.controls.typeBudget.value,
  });
  protected readonly unite = computed(() => UNITES_BUDGET[this.typeBudget()]);

  constructor() {
    const p = this.donnees.projet;
    if (p) {
      this.form.setValue({
        nom: p.nom, client: p.client, couleur: p.couleur, chefDeProjetId: p.chefDeProjetId, statut: p.statut,
        dateDebut: p.dateDebut, dateFin: p.dateFin, typeBudget: p.typeBudget, budget: p.budget,
        facturable: p.facturable, description: p.description,
      });
    }
    else if (this.droits?.role() === 'ProjectManager') {
      // F24-C3 : un chef de projet crée un projet dont il est le chef.
      const droits = this.droits;
      toObservable(droits.moi)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((moi) => {
          const chef = this.form.controls.chefDeProjetId;
          if (moi && chef.pristine) chef.setValue(moi.id);
        });
    }
    this.appliquerTypeBudget(this.form.controls.typeBudget.value);
    this.form.controls.typeBudget.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((t) => this.appliquerTypeBudget(t));
    this.form.controls.dateDebut.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.dateFin.updateValueAndValidity());
    this.modeleChoisi.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.prefillerDateFin());
    this.form.controls.dateDebut.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.prefillerDateFin());
  }

  private modele(): ModeleProjet | undefined {
    return this.modeles().find((m) => m.id === this.modeleChoisi.value);
  }

  /** Date de fin = début + durée du modèle − 1, dès qu'un modèle et une date de début sont connus. */
  private prefillerDateFin(): void {
    const modele = this.modele();
    const debut = this.form.controls.dateDebut.value;
    if (modele && debut) this.form.controls.dateFin.setValue(ajouterJours(debut, modele.dureeJours - 1));
  }

  /** Crée phases, jalons puis tâches du modèle, dépendances et phases recâblées sur les nouveaux ids. */
  private appliquerModele(projet: Projet, modele: ModeleProjet): Observable<Projet> {
    const genere = projetDepuisModele(modele, projet.dateDebut);
    const parallele = <T>(appels: Observable<T>[]): Observable<T[]> => (appels.length ? forkJoin(appels) : of([]));
    return forkJoin([
      parallele(genere.phases.map(({ cle, ...p }) => this.phaseService.create({ ...p, projetId: projet.id }).pipe(map((c) => [cle, c.id] as const)))),
      parallele(genere.jalons.map((j) => this.jalonService.create({ ...j, projetId: projet.id }))),
    ]).pipe(
      switchMap(([phases]) => {
        const idPhase = new Map(phases);
        return parallele(genere.taches.map((t) => this.tacheService.create({
          projetId: projet.id, phaseId: t.phaseCle ? (idPhase.get(t.phaseCle) ?? null) : null, nom: t.nom,
          personneId: null, dateDebut: t.dateDebut, dateFin: t.dateFin, heuresEstimees: t.heuresEstimees,
          statut: t.statut, predecesseurIds: [],
        }).pipe(map((c) => [t, c] as const))));
      }),
      switchMap((creees) => {
        const idTache = new Map(creees.map(([t, c]) => [t.cle, c.id]));
        return parallele(creees.filter(([t]) => t.predecesseurCles.length > 0).map(([t, c]) => this.tacheService.update({
          ...c, predecesseurIds: t.predecesseurCles.map((k) => idTache.get(k)).filter((id): id is Id => !!id),
        })));
      }),
      defaultIfEmpty([]),
      map(() => projet),
    );
  }

  /** Texte d'erreur d'un champ (premier code d'erreur connu), `null` s'il n'y en a pas. */
  protected message(champ: AbstractControl): string | null {
    const code = Object.keys(champ.errors ?? {})[0];
    return code ? MESSAGES[code] : null;
  }

  protected choisirCouleur(couleur: string): void {
    this.form.controls.couleur.setValue(couleur);
  }

  protected annuler(): void {
    this.dialogRef.close();
  }

  protected enregistrer(): void {
    this.form.controls.nom.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enCours()) return;
    const v = this.form.getRawValue();
    const donnees: Omit<Projet, 'id'> = {
      nom: v.nom.trim(), client: v.client.trim(), couleur: v.couleur, chefDeProjetId: v.chefDeProjetId,
      statut: v.statut, dateDebut: v.dateDebut, dateFin: v.dateFin, typeBudget: v.typeBudget,
      budget: v.typeBudget === 'aucun' ? 0 : (v.budget ?? 0), facturable: v.facturable, description: v.description,
    };
    this.enCours.set(true);
    const existant = this.donnees.projet;
    const modele = existant ? undefined : this.modele();
    const appel = existant
      ? this.projetService.update({ ...donnees, id: existant.id })
      : this.projetService.create(donnees).pipe(switchMap((p) => (modele ? this.appliquerModele(p, modele) : of(p))));
    appel.subscribe({
      next: (projet) => {
        this.notifications.succes(modele ? `Projet créé à partir du modèle « ${modele.nom} ».` : 'Projet enregistré.');
        this.dialogRef.close(projet);
      },
      error: () => {
        this.enCours.set(false);
        this.notifications.erreur();
      },
    });
  }

  /** Sans type de budget, le champ budget est désactivé (donc ignoré par la validation) et vaut 0. */
  private appliquerTypeBudget(type: TypeBudget): void {
    const budget = this.form.controls.budget;
    if (type === 'aucun') {
      budget.setValue(0);
      budget.disable();
    } else {
      budget.enable();
    }
  }

  /** Première couleur de la palette qu'aucun projet non archivé n'utilise, à défaut la première. */
  private couleurInitiale(): string {
    const existante = this.donnees.projet?.couleur;
    if (existante) return existante;
    const prises = new Set(this.projets().filter((p) => p.statut !== 'archive').map((p) => p.couleur));
    return PALETTE_PROJETS.find((c) => !prises.has(c)) ?? PALETTE_PROJETS[0];
  }

  private validerNom(c: AbstractControl<string>): ValidationErrors | null {
    const nom = c.value ?? '';
    if (nom.trim() === '') return { requis: true };
    if (!nomProjetValide(nom)) return { longueurNom: true };
    return nomProjetEnDouble(nom, this.projets(), this.idModifie) ? { double: true } : null;
  }

  private validerLongueurClient(c: AbstractControl<string>): ValidationErrors | null {
    return (c.value ?? '').length > LONGUEUR_NOM_MAX ? { longueurNom: true } : null;
  }

  private validerDescription(c: AbstractControl<string>): ValidationErrors | null {
    return descriptionValide(c.value ?? '') ? null : { longueurNote: true };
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

  private validerBudget(c: AbstractControl<number | null>): ValidationErrors | null {
    if (c.value === null) return { requis: true };
    return budgetValide(c.value) ? null : { negatif: true };
  }
}
