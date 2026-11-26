import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-parametres-general',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Général" />`,
})
export class ParametresGeneral {}
