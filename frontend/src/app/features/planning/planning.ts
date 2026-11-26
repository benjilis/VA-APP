import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-planning',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Planning" />`,
})
export class PlanningPage {}
