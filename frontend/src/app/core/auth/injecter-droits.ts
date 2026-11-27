import { inject } from '@angular/core';
import { AuthService } from './auth.service';
import { DroitsService } from './droits.service';

/** DroitsService si une authentification est fournie ; sinon `null` (aucun utilisateur : rien n'est restreint). */
export function injecterDroits(): DroitsService | null {
  return inject(AuthService, { optional: true }) ? inject(DroitsService) : null;
}
