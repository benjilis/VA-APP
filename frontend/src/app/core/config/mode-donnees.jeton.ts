import { InjectionToken } from '@angular/core';
import { MODE_DONNEES } from './mode-donnees';
import { ModeDonnees } from './mode-donnees.model';

/** Mode de données injectable (les tests peuvent le remplacer). Les composants lisent ce jeton, jamais `MODE_DONNEES`. */
export const MODE_DONNEES_JETON = new InjectionToken<ModeDonnees>('MODE_DONNEES_JETON', {
  providedIn: 'root',
  factory: () => MODE_DONNEES,
});
