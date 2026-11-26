import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-projets-liste',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Projets" />`,
})
export class ProjetsListe {}
