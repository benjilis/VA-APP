import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Barre d'avancement d'une tâche (0, 50 ou 100 selon le statut), doublée du pourcentage en texte. */
@Component({
  selector: 'app-gantt-progression',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'data-testid': 'gantt-progression',
    role: 'progressbar',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    '[attr.aria-valuenow]': 'valeur()',
    '[attr.aria-label]': '"Avancement de " + nom()',
  },
  template: `<span class="piste"><span class="rempli" [style.width.%]="valeur()"></span></span><span class="pourcentage">{{ valeur() }} %</span>`,
  styles: `
    :host { display: flex; align-items: center; gap: 6px; font: var(--mat-sys-body-small); color: var(--pl-encre-2); }
    .piste { flex: 1; height: 6px; border-radius: 3px; background: var(--pl-weekend); border: 1px solid var(--pl-bordure); box-sizing: border-box; overflow: hidden; }
    .rempli { display: block; height: 100%; background: var(--pl-accent); }
    .pourcentage { min-width: 3.2ch; text-align: right; }
  `,
})
export class GanttProgression {
  readonly valeur = input.required<number>();
  readonly nom = input.required<string>();
}
