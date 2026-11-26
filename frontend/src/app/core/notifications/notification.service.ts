import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

const DUREE_SUCCES_MS = 3000;
const DUREE_ERREUR_MS = 6000;
const MESSAGE_ERREUR_DEFAUT = 'Une erreur est survenue. Réessayez.';

export interface ActionNotification {
  libelle: string;
  executer: () => void;
  dureeMs?: number;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly snackBar = inject(MatSnackBar);

  succes(message: string, action?: ActionNotification): void {
    const ref = this.snackBar.open(message, action?.libelle, {
      duration: action?.dureeMs ?? DUREE_SUCCES_MS,
      panelClass: 'notification-succes',
    });
    if (action) ref.onAction().subscribe(() => action.executer());
  }

  erreur(message: string = MESSAGE_ERREUR_DEFAUT): void {
    this.snackBar.open(message, 'Fermer', { duration: DUREE_ERREUR_MS, panelClass: 'notification-erreur' });
  }
}
