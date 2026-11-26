import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Id } from '../../../core/domain/commun.model';
import { Affectation } from '../../../core/domain/planning.model';
import { Bloc } from './grille.types';

/** Bloc d'une affectation dans la grille : couleur du projet, provisoire en pointillés, bords tronqués. */
@Component({
  selector: 'app-grille-bloc',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let b = bloc();
    <button
      type="button"
      class="bloc"
      data-testid="bloc-affectation"
      [class.compact]="compact()"
      [attr.data-affectation-id]="b.affectation.id"
      [attr.data-piste]="b.piste"
      [attr.data-debut-index]="b.debutIndex"
      [attr.data-fin-index]="b.finIndex"
      [attr.title]="b.titre"
      [class.provisoire]="b.provisoire"
      [class.autre-projet]="autreProjet()"
      [attr.data-autre-projet]="autreProjet() ? 'true' : null"
      [class.tronque-avant]="b.tronqueAvant"
      [class.tronque-apres]="b.tronqueApres"
      [style.--couleur]="b.couleur"
      [style.--texte]="b.texte"
      [style.grid-column]="b.debutIndex + 1 + ' / ' + (b.finIndex + 2)"
      [style.grid-row]="b.piste + 2"
      (click)="activer.emit({ affectation: b.affectation, ctrl: $event.ctrlKey || $event.metaKey })"
      (contextmenu)="menu.emit({ evenement: $event, affectation: b.affectation })"
    >
      @if (b.tronqueAvant) {
        <span class="continuite" data-testid="continuite-avant" aria-hidden="true">‹</span>
      }
      <span class="nom-projet" data-testid="bloc-projet">{{ b.projet }}</span>
      @if (b.libelle) {
        <span class="libelle" data-testid="bloc-libelle">{{ b.libelle }}</span>
      }
      <span class="heures" data-testid="bloc-heures">{{ b.heures }}</span>
      @if (b.tronqueApres) {
        <span class="continuite" data-testid="continuite-apres" aria-hidden="true">›</span>
      }
    </button>
  `,
  styles: `
    :host { display: contents; }
    .bloc {
      z-index: 2; display: flex; align-items: center; gap: 6px; min-width: 0; margin: 1px 2px; padding: 0 6px;
      border: 1px solid var(--couleur); border-radius: var(--pl-rayon-s); background: var(--couleur); color: var(--texte);
      font: inherit; font-size: 12px; line-height: 16px; text-align: left; cursor: pointer; overflow: hidden;
    }
    .bloc:hover { filter: brightness(0.94); }
    .bloc.provisoire {
      background: color-mix(in srgb, var(--couleur) 25%, var(--pl-surface)); border: 1px dashed var(--couleur);
      color: var(--pl-encre);
    }
    .bloc.autre-projet {
      background: var(--pl-weekend); border: 1px solid var(--pl-bordure); color: var(--pl-encre-2); cursor: default;
    }
    .bloc.tronque-avant { margin-left: 0; border-top-left-radius: 0; border-bottom-left-radius: 0; }
    .bloc.tronque-apres { margin-right: 0; border-top-right-radius: 0; border-bottom-right-radius: 0; }
    .nom-projet { flex-shrink: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
    .libelle { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: 0.9; }
    .heures { margin-left: auto; flex-shrink: 0; font-variant-numeric: tabular-nums; font-weight: 500; }
    .continuite { flex-shrink: 0; font-size: 14px; font-weight: 700; line-height: 1; }
    .compact .libelle, .compact .heures { display: none; }
  `,
})
export class GrilleBloc {
  readonly bloc = input.required<Bloc>();
  /** Vue Mois : colonnes étroites, seuls le nom du projet et la couleur restent lisibles (le détail est en infobulle). */
  readonly compact = input(false);
  /** Projet mis en avant (vue Plan) : les blocs des autres projets sont grisés. */
  readonly projetMisEnAvant = input<Id | null>(null);
  protected readonly autreProjet = computed(() => {
    const p = this.projetMisEnAvant();
    return p !== null && this.bloc().affectation.projetId !== p;
  });
  readonly activer = output<{ affectation: Affectation; ctrl: boolean }>();
  readonly menu = output<{ evenement: MouseEvent; affectation: Affectation }>();
}
