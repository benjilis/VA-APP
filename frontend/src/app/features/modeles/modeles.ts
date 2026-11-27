import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BientotDisponible } from '../../shared/ui/bientot-disponible';

/** Page « Modèles de projet » (F29). Squelette : implémenté en vague 6. */
@Component({
  selector: 'app-modeles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BientotDisponible],
  template: `<app-bientot-disponible titre="Modèles de projet" />`,
})
export class ModelesPage {}
