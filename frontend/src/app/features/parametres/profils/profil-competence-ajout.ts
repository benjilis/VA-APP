import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { Id } from '../../../core/domain/commun.model';
import { Competence } from '../../../core/domain/referentiel.model';
import { normaliser } from '../../../core/utils/texte';

/** Champ d'ajout d'une compétence à un profil, avec autocomplétion et création à la volée (F23-C2). */
@Component({
  selector: 'app-profil-competence-ajout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatAutocompleteModule],
  template: `
    <input
      class="champ"
      aria-label="Ajouter une compétence au profil"
      placeholder="Ajouter une compétence"
      autocomplete="off"
      [formControl]="saisie"
      [matAutocomplete]="auto"
    />
    <mat-autocomplete #auto="matAutocomplete" [displayWith]="vide">
      @for (c of propositions(); track c.id) {
        <mat-option [value]="c.id" (onSelectionChange)="choisir($event.isUserInput, c.id)">{{ c.nom }}</mat-option>
      }
      @if (peutCreer()) {
        <mat-option [value]="nomSaisi()" (onSelectionChange)="creerCompetence($event.isUserInput)">Créer la compétence "{{ nomSaisi() }}"</mat-option>
      }
    </mat-autocomplete>
  `,
  styles: `
    .champ {
      width: 220px; height: 28px; padding: 0 8px; border: 1px dashed var(--pl-bordure); border-radius: var(--pl-rayon-s);
      background: var(--pl-surface); color: var(--pl-encre); font: inherit; font-size: 13px;
    }
    .champ::placeholder { color: var(--pl-encre-2); }
    .champ:hover { border-style: solid; }
  `,
})
export class ProfilCompetenceAjout {
  /** Catalogue complet. */
  readonly competences = input.required<Competence[]>();
  /** Compétences déjà associées au profil. */
  readonly associees = input.required<Id[]>();
  readonly ajouter = output<Id>();
  readonly creer = output<string>();

  protected readonly saisie = new FormControl('', { nonNullable: true });
  private readonly texte = toSignal(this.saisie.valueChanges, { initialValue: '' });
  protected readonly nomSaisi = computed(() => this.texte().trim());
  protected readonly vide = (): string => '';

  protected readonly propositions = computed(() => {
    const recherche = normaliser(this.texte());
    return this.competences().filter((c) => !this.associees().includes(c.id) && normaliser(c.nom).includes(recherche));
  });
  protected readonly peutCreer = computed(() => {
    const nom = normaliser(this.texte());
    return nom !== '' && !this.competences().some((c) => normaliser(c.nom) === nom);
  });

  protected choisir(parUtilisateur: boolean, id: Id): void {
    if (!parUtilisateur) return;
    this.ajouter.emit(id);
    this.saisie.setValue('');
  }

  protected creerCompetence(parUtilisateur: boolean): void {
    if (!parUtilisateur) return;
    this.creer.emit(this.nomSaisi());
    this.saisie.setValue('');
  }
}
