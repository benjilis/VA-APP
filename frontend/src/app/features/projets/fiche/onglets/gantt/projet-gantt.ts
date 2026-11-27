import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../../../../shared/ui/bientot-disponible';

/** Onglet « Gantt » de la fiche projet (F25, F26, F27). Squelette : implémenté en vague 6. */
@Component({
  selector: 'app-projet-gantt',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Gantt" />`,
})
export class ProjetGantt {}
