import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { NotificationService } from '../notifications/notification.service';
import { DroitsService } from './droits.service';

/** F24-C5 — Réserve les Paramètres à l'Admin : notifie puis renvoie vers le planning. */
export const parametresGuard: CanActivateFn = () => {
  if (inject(DroitsService).accederParametres()) return true;
  inject(NotificationService).erreur("Vous n'avez pas accès à cette page.");
  return inject(Router).createUrlTree(['/planning']);
};
