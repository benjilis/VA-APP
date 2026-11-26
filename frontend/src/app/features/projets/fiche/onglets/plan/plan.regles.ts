import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation } from '../../../../../core/domain/planning.model';
import { Jalon, Projet, Tache } from '../../../../../core/domain/projet.model';

interface Intervalle {
  dateDebut: IsoDate;
  dateFin: IsoDate;
}

/** F13-C3 : un jalon « à venir » dont la date est strictement passée est en retard. */
export function jalonEnRetard(jalon: Jalon, aujourdhui: IsoDate): boolean {
  return jalon.statut === 'a_venir' && jalon.date < aujourdhui;
}

/** F13-C2 : la phase commence avant le projet ou finit après lui (bornes incluses dans le projet). */
export function phaseHorsProjet(phase: Intervalle, projet: Intervalle): boolean {
  return phase.dateDebut < projet.dateDebut || phase.dateFin > projet.dateFin;
}

/** F13-C4 : affectations et tâches rattachées à une phase. */
export function elementsUtilisantPhase(
  phaseId: Id,
  affectations: Affectation[],
  taches: Tache[],
): { affectationIds: Id[]; tacheIds: Id[]; total: number } {
  const affectationIds = affectations.filter((a) => a.phaseId === phaseId).map((a) => a.id);
  const tacheIds = taches.filter((t) => t.phaseId === phaseId).map((t) => t.id);
  return { affectationIds, tacheIds, total: affectationIds.length + tacheIds.length };
}

/**
 * F15-C1 : personnes ayant une affectation du projet qui chevauche la période (ordre d'entrée conservé).
 * Un projet sans aucune affectation propose son chef de projet pour pouvoir commencer à planifier.
 */
export function personnesDuPlan(
  projet: Pick<Projet, 'id' | 'chefDeProjetId'>,
  personnes: Personne[],
  affectations: Affectation[],
  jours: IsoDate[],
): Personne[] {
  const duProjet = affectations.filter((a) => a.projetId === projet.id);
  if (duProjet.length === 0) {
    const chef = personnes.find((p) => p.id === projet.chefDeProjetId);
    return chef ? [chef] : [];
  }
  if (jours.length === 0) return [];
  const debut = jours[0];
  const fin = jours[jours.length - 1];
  const concernees = new Set(duProjet.filter((a) => a.dateDebut <= fin && a.dateFin >= debut).map((a) => a.personneId));
  return personnes.filter((p) => concernees.has(p.id));
}

/** F15-C2 : « Budget : X % restant » (jamais négatif) ou « Budget dépassé de X % » ; null sans budget. */
export function libelleBudgetRestant(pourcentage: number | null): string | null {
  if (pourcentage === null) return null;
  return pourcentage <= 100 ? `Budget : ${100 - pourcentage} % restant` : `Budget dépassé de ${pourcentage - 100} %`;
}
