import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, model } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { StatutCharge } from '../../../core/capacity';
import { Id } from '../../../core/domain/commun.model';
import { RECHERCHE_DEBOUNCE_MS } from '../../../core/domain/constantes';
import { CriteresPlanning, ReferentielsFiltres, criteresVides } from './filtres.model';

type FiltreListe = 'projetIds' | 'equipeIds' | 'lieuIds' | 'profilIds' | 'competenceIds';

const OPTIONS_CHARGE: { id: StatutCharge; nom: string }[] = [
  { id: 'surallocation', nom: 'Surallocation' },
  { id: 'sous_utilisation', nom: 'Sous-utilisation' },
  { id: 'normal', nom: 'Normal' },
];

/** Barre de filtres du planning (F12) : recherche, listes cumulables, « Mon planning ». */
@Component({
  selector: 'app-planning-filtres',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <section class="filtres" aria-label="Recherche et filtres du planning">
      <mat-form-field class="recherche" subscriptSizing="dynamic">
        <mat-label>Rechercher</mat-label>
        <input matInput type="search" aria-label="Rechercher une personne" placeholder="Nom" autocomplete="off"
          [value]="saisie()" (input)="saisirRecherche($any($event.target).value)" />
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Projet</mat-label>
        <mat-select multiple aria-label="Filtrer par projet" [value]="criteres().projetIds" (selectionChange)="filtrer('projetIds', $event.value)">
          @for (o of referentiels().projets; track o.id) { <mat-option [value]="o.id">{{ o.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Équipe</mat-label>
        <mat-select multiple aria-label="Filtrer par équipe" [value]="criteres().equipeIds" (selectionChange)="filtrer('equipeIds', $event.value)">
          @for (o of referentiels().equipes; track o.id) { <mat-option [value]="o.id">{{ o.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Lieu</mat-label>
        <mat-select multiple aria-label="Filtrer par lieu" [value]="criteres().lieuIds" (selectionChange)="filtrer('lieuIds', $event.value)">
          @for (o of referentiels().lieux; track o.id) { <mat-option [value]="o.id">{{ o.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Profil</mat-label>
        <mat-select multiple aria-label="Filtrer par profil" [value]="criteres().profilIds" (selectionChange)="filtrer('profilIds', $event.value)">
          @for (o of referentiels().profils; track o.id) { <mat-option [value]="o.id">{{ o.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Compétence</mat-label>
        <mat-select multiple aria-label="Filtrer par compétence" [value]="criteres().competenceIds" (selectionChange)="filtrer('competenceIds', $event.value)">
          @for (o of referentiels().competences; track o.id) { <mat-option [value]="o.id">{{ o.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Charge</mat-label>
        <mat-select multiple aria-label="Filtrer par charge" [value]="criteres().charges" (selectionChange)="filtrerCharge($event.value)">
          @for (o of optionsCharge; track o.id) { <mat-option [value]="o.id">{{ o.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-checkbox [checked]="criteres().monPlanning" (change)="basculerMonPlanning($event.checked)">Mon planning</mat-checkbox>
      <button matButton type="button" class="effacer" [disabled]="!filtresActifs()" (click)="effacer()">Effacer les filtres</button>
    </section>
  `,
  styles: `
    :host { display: block; }
    .filtres {
      display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px;
      --mat-form-field-container-height: 40px;
      --mat-form-field-container-vertical-padding: 8px;
      --mat-form-field-filled-with-label-container-padding-top: 16px;
      --mat-form-field-filled-with-label-container-padding-bottom: 2px;
    }
    .filtres mat-form-field { width: 142px; font-size: 13px; }
    .filtres .recherche { width: 200px; }
    .effacer { color: var(--pl-encre-2); }
  `,
})
export class PlanningFiltres {
  private readonly destroyRef = inject(DestroyRef);

  readonly criteres = model<CriteresPlanning>(criteresVides());
  readonly referentiels = input.required<ReferentielsFiltres>();

  protected readonly optionsCharge = OPTIONS_CHARGE;
  /** Texte tel que saisi ; `criteres().recherche` ne le suit qu'après le délai anti-rebond. */
  protected readonly saisie = linkedSignal(() => this.criteres().recherche);
  private minuteur: ReturnType<typeof setTimeout> | undefined;

  protected readonly filtresActifs = computed(() => {
    const c = this.criteres();
    return (
      this.saisie() !== '' || c.monPlanning || c.charges.length > 0 ||
      c.projetIds.length + c.equipeIds.length + c.lieuIds.length + c.profilIds.length + c.competenceIds.length > 0
    );
  });

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.minuteur));
  }

  protected saisirRecherche(valeur: string): void {
    this.saisie.set(valeur);
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.criteres.update((c) => ({ ...c, recherche: valeur })), RECHERCHE_DEBOUNCE_MS);
  }

  protected filtrer(filtre: FiltreListe, valeurs: Id[]): void {
    this.criteres.update((c) => ({ ...c, [filtre]: valeurs }));
  }

  protected filtrerCharge(charges: StatutCharge[]): void {
    this.criteres.update((c) => ({ ...c, charges }));
  }

  protected basculerMonPlanning(monPlanning: boolean): void {
    this.criteres.update((c) => ({ ...c, monPlanning }));
  }

  protected effacer(): void {
    clearTimeout(this.minuteur);
    this.saisie.set('');
    this.criteres.set(criteresVides());
  }
}
