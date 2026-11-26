import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../../../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-projet-plan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Plan" />`,
})
export class ProjetPlan {}
