import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-parametres-profils',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Profils et compétences" />`,
})
export class ParametresProfils {}
