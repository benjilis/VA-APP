import { ApplicationRef, Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { Tache } from '../../../../../core/domain/projet.model';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { confirmer } from '../../../../../shared/ui/confirmation-dialog';
import { messageCascade, planCascade } from './cascade';

const DUREE_ANNULATION_MS = 5000;

/** Enregistre une tâche modifiée et propose de décaler ses successeurs (F27). */
@Injectable({ providedIn: 'root' })
export class CascadeService {
  private readonly taches = inject(TacheService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly appRef = inject(ApplicationRef);

  /** Enregistre `apres` ; renvoie le nombre de tâches décalées (0 si aucune ou refus). */
  async appliquer(avant: Tache, apres: Tache): Promise<number> {
    await firstValueFrom(this.taches.update(apres));
    const memeProjet = (await firstValueFrom(this.taches.list())).filter((t) => t.projetId === apres.projetId);
    const plan = planCascade(apres, avant, memeProjet);
    if (plan.length === 0) return 0;

    const reponse = confirmer(this.dialog, messageCascade(plan.length), 'Décaler', 'Ne pas décaler');
    this.appRef.tick(); // rend le contenu du dialogue tout de suite
    const decaler = await firstValueFrom(reponse);
    if (!decaler) return 0;

    const originaux = new Map(memeProjet.map((t) => [t.id, t]));
    await Promise.all(plan.map((t) => firstValueFrom(this.taches.update(t))));
    this.notifications.succes(`${plan.length} tâche(s) décalée(s).`, {
      libelle: 'Annuler',
      dureeMs: DUREE_ANNULATION_MS,
      executer: () => this.annuler(avant, plan, originaux),
    });
    return plan.length;
  }

  private async annuler(
    avant: Tache,
    plan: Tache[],
    originaux: Map<string, Tache>,
  ): Promise<number> {
    await firstValueFrom(this.taches.update(avant));
    await Promise.all(plan.map((t) => firstValueFrom(this.taches.update(originaux.get(t.id)!))));
    return plan.length;
  }
}
