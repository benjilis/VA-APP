import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SegmentEntete } from './gantt.logique';

/** En-tête collant de l'échelle du Gantt : deux rangées de segments (mois/jours, mois/semaines, années/mois). */
@Component({
  selector: 'app-gantt-entete',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rang">
      @for (s of haut(); track s.gauche) {
        <span class="segment haut" [style.left.px]="s.gauche" [style.width.px]="s.largeur">{{ s.libelle }}</span>
      }
    </div>
    <div class="rang">
      @for (s of bas(); track s.gauche) {
        <span class="segment" [class.weekend]="s.weekend" [style.left.px]="s.gauche" [style.width.px]="s.largeur">{{ s.libelle }}</span>
      }
    </div>
  `,
  styles: `
    :host { position: sticky; top: 0; z-index: 4; display: block; height: 44px; box-sizing: border-box; background: var(--pl-papier); border-bottom: 1px solid var(--pl-bordure); }
    .rang { position: relative; height: 22px; }
    .rang + .rang { border-top: 1px solid var(--pl-bordure); }
    .segment {
      position: absolute; top: 0; bottom: 0; box-sizing: border-box; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
      padding: 0 4px; font-size: 12px; line-height: 21px; border-left: 1px solid var(--pl-bordure); color: var(--pl-encre-2);
    }
    .haut { color: var(--pl-encre); font-weight: 500; }
    .weekend { background: var(--pl-weekend); }
  `,
})
export class GanttEntete {
  readonly haut = input.required<SegmentEntete[]>();
  readonly bas = input.required<SegmentEntete[]>();
}
