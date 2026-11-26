import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-personnes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Personnes" />`,
})
export class PersonnesPage {}
