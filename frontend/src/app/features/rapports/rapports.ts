import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-rapports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Rapports" />`,
})
export class RapportsPage {}
