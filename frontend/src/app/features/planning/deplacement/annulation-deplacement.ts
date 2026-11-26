import { Injectable, inject } from '@angular/core';
import { Affectation } from '../../../core/domain/planning.model';
import { NotificationService } from '../../../core/notifications/notification.service';
import { AffectationService } from '../../../core/services/affectation.service';

export const ANNULATION_DUREE_MS = 5000;

/** Mémorise l'état d'avant un déplacement pour pouvoir le restaurer pendant 5 s (F11-C5). */
@Injectable({ providedIn: 'root' })
export class AnnulationDeplacement {
  private readonly service = inject(AffectationService);
  private avant: Affectation[] | null = null;
  private minuteur: ReturnType<typeof setTimeout> | undefined;

  memoriser(avant: Affectation[]): void {
    clearTimeout(this.minuteur);
    this.avant = avant;
    this.minuteur = setTimeout(() => (this.avant = null), ANNULATION_DUREE_MS);
  }

  annuler(): void {
    const avant = this.avant;
    clearTimeout(this.minuteur);
    this.avant = null;
    if (!avant) return;
    for (const a of avant) this.service.update(a).subscribe();
  }
}

export function notifierDeplacement(notification: NotificationService, annulation: AnnulationDeplacement): void {
  notification.succes('Affectation déplacée.', {
    libelle: 'Annuler',
    executer: () => annulation.annuler(),
    dureeMs: ANNULATION_DUREE_MS,
  });
}
