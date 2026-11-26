import { InjectionToken } from '@angular/core';
import { MOCK_LATENCE_MS as LATENCE_PAR_DEFAUT } from '../domain/constantes';

/** Latence simulée de chaque appel mock, en ms (0 dans les tests). */
export const MOCK_LATENCE_MS = new InjectionToken<number>('MOCK_LATENCE_MS', {
  providedIn: 'root',
  factory: () => LATENCE_PAR_DEFAUT,
});

/** Quand la fonction renvoie true, l'appel mock échoue avec Error('MOCK_ERREUR'). */
export const MOCK_ERREUR = new InjectionToken<() => boolean>('MOCK_ERREUR', {
  providedIn: 'root',
  factory: () => () => false,
});
