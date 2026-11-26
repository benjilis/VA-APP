import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Contenu provisoire des pages et onglets pas encore réalisés. */
@Component({
  selector: 'app-bientot-disponible',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="titre">{{ titre() }}</h2>
    <p class="texte">Bientôt disponible.</p>
  `,
  styles: `
    .titre { margin: 0 0 4px; font: var(--mat-sys-title-large); }
    .texte { margin: 0; color: var(--pl-encre-2); }
  `,
})
export class BientotDisponible {
  readonly titre = input.required<string>();
}
