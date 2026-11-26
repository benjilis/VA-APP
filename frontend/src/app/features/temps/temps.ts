import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-temps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Temps" />`,
})
export class TempsPage {}
