import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Compétences en puces ; au-delà de `max`, une puce « +N » (le détail est dans l'infobulle et le texte masqué). */
@Component({
  selector: 'app-puces-competences',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="puces" [attr.aria-label]="etiquette()">
      @for (nom of visibles(); track nom) {
        <li class="puce">{{ nom }}</li>
      }
      @if (reste().length > 0) {
        <li class="puce reste" [attr.title]="reste().join(', ')">
          +{{ reste().length }}<span class="sr-only"> : {{ reste().join(', ') }}</span>
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .puces { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; padding: 0; list-style: none; }
    .puce {
      max-width: 160px; padding: 1px 8px; overflow: hidden; border-radius: var(--pl-rayon-s);
      background: var(--pl-papier); border: 1px solid var(--pl-bordure); color: var(--pl-encre);
      font-size: 12px; line-height: 18px; white-space: nowrap; text-overflow: ellipsis;
    }
    .puce.reste { background: var(--pl-surface); color: var(--pl-encre-2); font-weight: 600; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  `,
})
export class PucesCompetences {
  readonly noms = input.required<string[]>();
  readonly max = input(3);
  readonly etiquette = input('Compétences');

  protected readonly visibles = computed(() => this.noms().slice(0, this.max()));
  protected readonly reste = computed(() => this.noms().slice(this.max()));
}
