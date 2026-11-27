import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Id } from '../../../../../core/domain/commun.model';

export interface FlecheGantt {
  cle: string;
  de: Id;
  vers: Id;
  trace: string;
  pointe: string;
  conflit: boolean;
  critique: boolean;
}

/** Couche SVG des dépendances fin → début, sous les barres. Conflit : pointillés rouges ; critique : trait épais. */
@Component({
  selector: 'app-gantt-fleches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.width]="largeur()" [attr.height]="hauteur()" aria-hidden="true">
      @for (f of fleches(); track f.cle) {
        <g
          class="dependance" data-testid="gantt-dependance" [attr.data-de]="f.de" [attr.data-vers]="f.vers"
          [attr.data-conflit]="f.conflit ? 'true' : 'false'" [attr.data-critique]="f.critique ? 'true' : 'false'"
        >
          <path [attr.d]="f.trace" />
          <polygon [attr.points]="f.pointe" />
        </g>
      }
    </svg>
  `,
  styles: `
    :host { position: absolute; inset: 0; z-index: 1; pointer-events: none; }
    svg { overflow: visible; }
    path { fill: none; stroke: var(--pl-encre-2); stroke-width: 1.5; }
    polygon { fill: var(--pl-encre-2); }
    [data-critique='true'] path { stroke: var(--pl-encre); stroke-width: 2.25; }
    [data-critique='true'] polygon { fill: var(--pl-encre); }
    [data-conflit='true'] path { stroke: var(--pl-surcharge); stroke-width: 2; stroke-dasharray: 5 3; }
    [data-conflit='true'] polygon { fill: var(--pl-surcharge); }
    :host-context(.chemin-actif) [data-critique='false']:not([data-conflit='true']) { opacity: 0.3; }
  `,
})
export class GanttFleches {
  readonly fleches = input.required<FlecheGantt[]>();
  readonly largeur = input.required<number>();
  readonly hauteur = input.required<number>();
}
