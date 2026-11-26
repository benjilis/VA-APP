import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-parametres-lieux',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Lieux et jours fériés" />`,
})
export class ParametresLieux {}
