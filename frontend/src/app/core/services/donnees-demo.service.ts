import { Signal } from '@angular/core';
import { Observable } from 'rxjs';

export abstract class DonneesDemoService {
  /** Remplace toutes les données par le jeu initial (F02-C5). */
  abstract reinitialiser(): Observable<void>;
  /** false si localStorage indisponible : afficher le bandeau de F02. */
  abstract readonly persistanceDisponible: Signal<boolean>;
}
