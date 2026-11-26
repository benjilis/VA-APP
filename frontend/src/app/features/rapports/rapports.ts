import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RapportUtilisation } from './rapport-utilisation';

/** Page Rapports ; le rapport d'utilisation (F20) en est le contenu principal, d'autres rapports s'y ajouteront en onglets. */
@Component({
  selector: 'app-rapports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RapportUtilisation],
  template: `
    <h1>Rapports</h1>
    <app-rapport-utilisation />
  `,
  styles: `
    :host { display: block; }
    h1 { margin: 0 0 16px; font: var(--mat-sys-headline-small); }
  `,
})
export class RapportsPage {}
