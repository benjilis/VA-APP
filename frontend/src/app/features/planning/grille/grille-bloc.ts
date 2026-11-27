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
      [attr.data-modifiable]="modifiable() ? 'true' : 'false'"
      [class.lecture-seule]="!modifiable()"
      [class.provisoire]="b.provisoire"
      [class.selectionne]="selectionne()"
      [class.glisse]="decalage() !== null"
      [style.transform]="decalage() ? 'translate(' + decalage()!.x + 'px, ' + decalage()!.y + 'px)' : null"
      [class.autre-projet]="autreProjet()"
      [attr.data-autre-projet]="autreProjet() ? 'true' : null"
      [class.tronque-avant]="b.tronqueAvant"
      [class.tronque-apres]="b.tronqueApres"
      [style.--couleur]="b.couleur"
      [style.--texte]="b.texte"
      [style.grid-column]="b.debutIndex + 1 + ' / ' + (b.finIndex + 2)"
      [style.grid-row]="b.piste + 2"
      (pointerdown)="modifiable() && demarrer.emit({ evenement: $event, affectation: b.affectation, mode: 'deplacer' })"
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
      } @else if (modifiable()) {
        <span
          class="poignee"
          data-testid="poignee-redimensionnement"
          aria-hidden="true"
          title="Glisser pour changer la date de fin"
          (pointerdown)="$event.stopPropagation(); demarrer.emit({ evenement: $event, affectation: b.affectation, mode: 'redimensionner' })"
        ></span>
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
    .bloc { position: relative; touch-action: none; user-select: none; }
    .bloc:hover { filter: brightness(0.94); }
    .bloc.lecture-seule { cursor: default; }
    .bloc.lecture-seule:hover { filter: none; }
    .bloc.selectionne { outline: 2px solid var(--pl-accent); outline-offset: 1px; box-shadow: 0 0 0 4px var(--pl-accent-clair); }
    .bloc.glisse { z-index: 6; opacity: 0.75; cursor: grabbing; pointer-events: none; box-shadow: 0 6px 16px rgb(20 35 42 / 0.3); filter: none; }
    .poignee {
      position: absolute; top: 0; right: 0; bottom: 0; width: 8px; cursor: ew-resize;
      background: linear-gradient(90deg, transparent, rgb(0 0 0 / 0.28));
    }
    .poignee:hover { background: linear-gradient(90deg, transparent, rgb(0 0 0 / 0.5)); }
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
  readonly selectionne = input(false);
  /** F24 : faux = lecture seule (ni déplacement, ni redimensionnement, ni modification). */
  readonly modifiable = input(true);
  /** Décalage en pixels pendant un glisser-déposer ; `null` hors glisser. */
  readonly decalage = input<{ x: number; y: number } | null>(null);
  readonly demarrer = output<{ evenement: PointerEvent; affectation: Affectation; mode: 'deplacer' | 'redimensionner' }>();
  /** Projet mis en avant (vue Plan) : les blocs des autres projets sont grisés. */
  readonly projetMisEnAvant = input<Id | null>(null);
  protected readonly autreProjet = computed(() => {
    const p = this.projetMisEnAvant();
    return p !== null && this.bloc().affectation.projetId !== p;
  });
  readonly activer = output<{ affectation: Affectation; ctrl: boolean }>();
  readonly menu = output<{ evenement: MouseEvent; affectation: Affectation }>();
}
