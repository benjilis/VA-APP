import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../../../../shared/ui/bientot-disponible';

@Component({
  selector: 'app-projet-taches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Tâches" />`,
})
export class ProjetTaches {}
