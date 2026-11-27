import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Jalon, StatutJalon } from '../../../../../core/domain/projet.model';
import { formatFr } from '../../../../../core/utils/dates';

const LIBELLES: Record<StatutJalon, string> = { a_venir: 'à venir', atteint: 'atteint', manque: 'manqué' };

/** Jalon du Gantt : losange à sa date. Statut : vide (à venir), plein sarcelle (atteint), plein rouge (manqué). */
@Component({
  selector: 'app-gantt-jalon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'data-testid': 'gantt-jalon',
    role: 'img',
    '[attr.data-date]': 'jalon().date',
    '[attr.data-statut]': 'jalon().statut',
    '[attr.aria-label]': 'description()',
    '[attr.title]': 'jalon().nom + " (" + statut() + ")"',
    '[style.left.px]': 'gauche()',
    '[style.width.px]': 'largeur()',
  },
  template: `<span class="losange"></span><span class="nom">{{ jalon().nom }}</span>`,
  styles: `
    :host { position: absolute; top: 50%; height: 0; z-index: 2; }
    .losange {
      position: absolute; left: 50%; top: 0; width: 14px; height: 14px; box-sizing: border-box;
      transform: translate(-50%, -50%) rotate(45deg); border: 2px solid var(--pl-encre); background: var(--pl-surface);
    }
    :host([data-statut='atteint']) .losange { background: var(--pl-accent); border-color: var(--pl-accent-fonce); }
    :host([data-statut='manque']) .losange { background: var(--pl-surcharge); border-color: var(--pl-surcharge); }
    .nom { position: absolute; left: calc(50% + 13px); top: 0; transform: translateY(-50%); white-space: nowrap; font-size: 12px; font-weight: 500; }
  `,
})
export class GanttJalon {
  readonly jalon = input.required<Jalon>();
  readonly gauche = input.required<number>();
  readonly largeur = input.required<number>();
  protected readonly statut = computed(() => LIBELLES[this.jalon().statut]);
  protected readonly description = computed(() => `Jalon ${this.jalon().nom}, ${formatFr(this.jalon().date)}, ${this.statut()}`);
}
