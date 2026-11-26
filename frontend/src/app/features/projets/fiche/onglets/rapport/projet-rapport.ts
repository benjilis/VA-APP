import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../../../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-projet-rapport',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Rapport" />`,
})
export class ProjetRapport {}
