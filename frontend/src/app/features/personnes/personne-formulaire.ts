import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { startWith } from 'rxjs';
import { Id } from '../../core/domain/commun.model';
import { DEVISE, HEURES_JOUR_DEFAUT, LONGUEUR_NOM_MAX } from '../../core/domain/constantes';
import { Personne, TypePersonne } from '../../core/domain/personne.model';
import { NotificationService } from '../../core/notifications/notification.service';
import { CompetenceService } from '../../core/services/competence.service';
import { EquipeService } from '../../core/services/equipe.service';
import { LieuService } from '../../core/services/lieu.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { normaliser } from '../../core/utils/texte';
import { repartirCompetences } from '../parametres/profils/profils.regles';
import { emailDejaUtilise, heuresParJourValides } from './personne.regles';

export interface DonneesPersonneFormulaire {
  /** null pour une création. */
  personne: Personne | null;
}

/** Dialogue de création et de modification d'une personne (F04-C4, F04-C5, F23-C4, F23-C5). */
@Component({
  selector: 'app-personne-formulaire',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, MatAutocompleteModule, MatButtonModule, MatCheckboxModule, MatDialogModule,
    MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ donnees.personne ? 'Modifier la personne' : 'Ajouter une personne' }}</h2>
    <form [formGroup]="form" (ngSubmit)="enregistrer()" novalidate>
      <mat-dialog-content class="contenu">
        <div class="grille">
          <mat-form-field class="pleine">
            <mat-label>Nom</mat-label>
            <input matInput formControlName="nom" autocomplete="off" required />
            <mat-error>
              @if (form.controls.nom.hasError('required')) {
                Saisissez un nom.
              } @else {
                Le nom ne peut pas dépasser {{ longueurMax }} caractères.
              }
            </mat-error>
          </mat-form-field>

          <mat-form-field class="pleine">
            <mat-label>E-mail</mat-label>
            <input matInput type="email" formControlName="email" autocomplete="off" required />
            <mat-error>
              @if (form.controls.email.hasError('required')) {
                Saisissez une adresse e-mail.
              } @else if (form.controls.email.hasError('emailPris')) {
                Cet e-mail est déjà utilisé.
              } @else {
                Saisissez une adresse e-mail valide.
              }
            </mat-error>
          </mat-form-field>

          <mat-form-field>
            <mat-label>Équipe</mat-label>
            <mat-select formControlName="equipeId">
              <mat-option [value]="null">Aucune</mat-option>
              @for (e of equipes(); track e.id) {
                <mat-option [value]="e.id">{{ e.nom }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field>
            <mat-label>Lieu</mat-label>
            <mat-select formControlName="lieuId">
              <mat-option [value]="null">Aucun</mat-option>
              @for (l of lieux(); track l.id) {
                <mat-option [value]="l.id">{{ l.nom }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field>
            <mat-label>Heures par jour</mat-label>
            <input matInput type="number" step="0.5" formControlName="heuresParJour" />
            <mat-error>Saisissez une valeur entre 0,5 et 24.</mat-error>
          </mat-form-field>

          <mat-form-field>
            <mat-label>Taux horaire ({{ devise }})</mat-label>
            <input matInput type="number" min="0" step="1" formControlName="tauxHoraire" />
            <mat-hint>Facultatif</mat-hint>
            <mat-error>Saisissez un montant positif ou nul.</mat-error>
          </mat-form-field>

          <mat-form-field class="pleine">
            <mat-label>Type</mat-label>
            <mat-select formControlName="type">
              <mat-option value="salarie">Salarié</mat-option>
              <mat-option value="freelance">Freelance</mat-option>
            </mat-select>
          </mat-form-field>
        </div>

        <fieldset class="competences">
          <legend>Profil et compétences</legend>
          <mat-form-field class="pleine">
            <mat-label>Profil</mat-label>
            <mat-select formControlName="profilId" required>
              @for (p of profils(); track p.id) {
                <mat-option [value]="p.id">{{ p.nom }}</mat-option>
              }
            </mat-select>
            <mat-error>Choisissez un profil.</mat-error>
          </mat-form-field>

          <div class="groupe" role="group" aria-label="Compétences du profil">
            <h3>Compétences du profil</h3>
            @if (!profil()) {
              <p class="indication">Choisissez un profil pour afficher ses compétences.</p>
            } @else if (competencesDuProfil().length === 0) {
              <p class="indication">Aucune compétence associée à ce profil.</p>
            } @else {
              <div class="cases">
                @for (c of competencesDuProfil(); track c.id) {
                  <mat-checkbox [checked]="competenceIds().includes(c.id)" (change)="basculer(c.id, $event.checked)">{{ c.nom }}</mat-checkbox>
                }
              </div>
            }
          </div>

          <div class="groupe" role="group" aria-label="Autres compétences">
            <h3>Autres compétences</h3>
            @if (autresRetenues().length > 0) {
              <ul class="autres">
                @for (c of autresRetenues(); track c.id) {
                  <li class="competence-autre">
                    <span class="competence-autre-nom">{{ c.nom }}</span>
                    <button type="button" class="retirer" [attr.aria-label]="'Retirer ' + c.nom" (click)="basculer(c.id, false)">
                      <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">close</mat-icon>
                    </button>
                  </li>
                }
              </ul>
            }
            <mat-form-field class="pleine">
              <mat-label>Ajouter une compétence</mat-label>
              <input matInput aria-label="Ajouter une compétence" autocomplete="off" [formControl]="saisieAutre" [matAutocomplete]="auto" />
              <mat-autocomplete #auto="matAutocomplete" [displayWith]="vide">
                @for (c of propositions(); track c.id) {
                  <mat-option [value]="c.id" (onSelectionChange)="ajouterAutre(c.id, $event.isUserInput)">{{ c.nom }}</mat-option>
                }
              </mat-autocomplete>
            </mat-form-field>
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
    .contenu { display: flex; flex-direction: column; gap: 4px; min-width: 560px; }
    .grille { display: grid; grid-template-columns: 1fr 1fr; column-gap: 16px; }
    .pleine { grid-column: 1 / -1; width: 100%; }
    .competences { margin: 4px 0 0; padding: 12px 16px 4px; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    .competences legend { padding: 0 6px; font: var(--mat-sys-label-large); color: var(--pl-encre-2); }
    .groupe { margin-bottom: 8px; }
    .groupe h3 { margin: 0 0 4px; font: 600 14px/20px var(--mat-sys-plain-family, inherit); }
    .indication { margin: 0 0 8px; color: var(--pl-encre-2); }
    .cases { display: grid; grid-template-columns: 1fr 1fr; }
    .autres { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 8px; padding: 0; list-style: none; }
    .competence-autre {
      display: inline-flex; align-items: center; gap: 2px; padding: 0 2px 0 8px; border: 1px solid var(--pl-bordure);
      border-radius: var(--pl-rayon-s); background: var(--pl-papier); font-size: 13px; line-height: 22px;
    }
    .retirer { display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: var(--pl-rayon-s); background: none; color: var(--pl-encre-2); cursor: pointer; }
    .retirer:hover { background: var(--pl-bordure); color: var(--pl-encre); }
    .retirer mat-icon { width: 16px; height: 16px; font-size: 16px; }
  `,
})
export class PersonneFormulaire {
  protected readonly donnees = inject<DonneesPersonneFormulaire>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<PersonneFormulaire, Personne>>(MatDialogRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly service = inject(PersonneService);
  private readonly notifications = inject(NotificationService);

  protected readonly longueurMax = LONGUEUR_NOM_MAX;
  protected readonly devise = DEVISE;

  protected readonly profils = toSignal(inject(ProfilService).watchAll(), { initialValue: [] });
  protected readonly competences = toSignal(inject(CompetenceService).watchAll(), { initialValue: [] });
  protected readonly equipes = toSignal(inject(EquipeService).watchAll(), { initialValue: [] });
  protected readonly lieux = toSignal(inject(LieuService).watchAll(), { initialValue: [] });
  private readonly personnes = toSignal(this.service.watchAll(), { initialValue: [] });

  protected readonly form = new FormGroup({
    nom: new FormControl('', {
      nonNullable: true,
      validators: [
        (c: AbstractControl): ValidationErrors | null => (String(c.value).trim() === '' ? { required: true } : null),
        Validators.maxLength(LONGUEUR_NOM_MAX),
      ],
    }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.email,
        (c: AbstractControl): ValidationErrors | null =>
          emailDejaUtilise(c.value, this.personnes(), this.donnees.personne?.id) ? { emailPris: true } : null,
      ],
    }),
    profilId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    equipeId: new FormControl<Id | null>(null),
    lieuId: new FormControl<Id | null>(null),
    heuresParJour: new FormControl<number | null>(HEURES_JOUR_DEFAUT, {
      validators: [(c: AbstractControl): ValidationErrors | null => (c.value !== null && heuresParJourValides(c.value) ? null : { heures: true })],
    }),
    tauxHoraire: new FormControl<number | null>(null, { validators: [Validators.min(0)] }),
    type: new FormControl<TypePersonne>('salarie', { nonNullable: true }),
  });

  protected readonly competenceIds = signal<Id[]>([]);
  protected readonly saisieAutre = new FormControl('', { nonNullable: true });
  private readonly saisie = toSignal(this.saisieAutre.valueChanges, { initialValue: '' });
  private readonly profilId = toSignal(this.form.controls.profilId.valueChanges.pipe(startWith('')), { initialValue: '' });
  private readonly enCours = signal(false);

  protected readonly profil = computed(() => this.profils().find((p) => p.id === this.profilId()));
  private readonly repartition = computed(() => repartirCompetences(this.profil(), this.competenceIds()));
  protected readonly competencesDuProfil = computed(() => {
    const ids = this.profil()?.competenceIds ?? [];
    return this.competences().filter((c) => ids.includes(c.id));
  });
  protected readonly autresRetenues = computed(() =>
    this.repartition()
      .autres.map((id) => this.competences().find((c) => c.id === id))
      .filter((c) => c !== undefined),
  );
  protected readonly propositions = computed(() => {
    const recherche = normaliser(this.saisie());
    const exclues = new Set([...(this.profil()?.competenceIds ?? []), ...this.competenceIds()]);
    return this.competences().filter((c) => !exclues.has(c.id) && normaliser(c.nom).includes(recherche));
  });

  protected readonly vide = (): string => '';

  constructor() {
    const personne = this.donnees.personne;
    if (personne) {
      this.form.patchValue({
        nom: personne.nom, email: personne.email, profilId: personne.profilId, equipeId: personne.equipeId,
        lieuId: personne.lieuId, heuresParJour: personne.heuresParJour, tauxHoraire: personne.tauxHoraire, type: personne.type,
      });
      this.competenceIds.set([...personne.competenceIds]);
    }
  }

  protected basculer(id: Id, coche: boolean): void {
    this.competenceIds.update((ids) => (coche ? (ids.includes(id) ? ids : [...ids, id]) : ids.filter((i) => i !== id)));
  }

  protected ajouterAutre(id: Id, parUtilisateur: boolean): void {
    if (!parUtilisateur) return;
    this.basculer(id, true);
    this.saisieAutre.setValue('');
  }

  protected annuler(): void {
    this.ref.close();
  }

  protected enregistrer(): void {
    this.form.controls.email.updateValueAndValidity();
    this.form.markAllAsTouched();
    this.cdr.detectChanges();
    if (this.form.invalid || this.enCours()) return;

    const v = this.form.getRawValue();
    const champs = {
      nom: v.nom.trim(), email: v.email.trim(), profilId: v.profilId, competenceIds: this.competenceIds(),
      equipeId: v.equipeId, lieuId: v.lieuId, heuresParJour: v.heuresParJour as number,
      tauxHoraire: v.tauxHoraire, type: v.type,
    };
    const existante = this.donnees.personne;
    this.enCours.set(true);
    const appel = existante
      ? this.service.update({ ...existante, ...champs })
      : this.service.create({ ...champs, archive: false });
    appel.subscribe({
      next: (personne) => this.ref.close(personne),
      error: () => {
        this.enCours.set(false);
        this.notifications.erreur();
      },
    });
  }
}
