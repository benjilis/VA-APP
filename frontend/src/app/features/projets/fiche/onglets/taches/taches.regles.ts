import { ContexteCapacite, heuresAffectation } from '../../../../../core/capacity';
import { Id } from '../../../../../core/domain/commun.model';
import { LONGUEUR_NOM_MAX } from '../../../../../core/domain/constantes';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation } from '../../../../../core/domain/planning.model';
import { Tache } from '../../../../../core/domain/projet.model';

/**
 * Vrai si donner `predecesseurIds` à la tâche `tacheId` fermerait une boucle de dépendances (F14-C4).
 * Les prédécesseurs actuels de la tâche sont remplacés par ceux proposés ; une tâche nouvelle n'a pas encore de successeur.
 */
export function creeUnCycle(tacheId: Id, predecesseurIds: Id[], taches: Tache[]): boolean {
  const parId = new Map(taches.map((t) => [t.id, t.predecesseurIds]));
  const vus = new Set<Id>();
  const pile = [...predecesseurIds];
  while (pile.length > 0) {
    const courant = pile.pop()!;
    if (courant === tacheId) return true;
    if (vus.has(courant)) continue;
    vus.add(courant);
    pile.push(...(parId.get(courant) ?? []));
  }
  return false;
}

/** Prédécesseurs qui finissent strictement après le début de la tâche (F14-C3) ; un prédécesseur inconnu est ignoré. */
export function conflitsDeDependance(tache: Tache, taches: Tache[]): Tache[] {
  return tache.predecesseurIds
    .map((id) => taches.find((t) => t.id === id))
    .filter((p): p is Tache => p !== undefined && p.dateFin > tache.dateDebut);
}

/** Heures des affectations confirmées liées à la tâche (F14-C5). */
export function heuresPlanifieesTache(
  tache: Tache, affectations: Affectation[], personnes: Personne[], ctx: ContexteCapacite,
): number {
  return affectations
    .filter((a) => a.tacheId === tache.id && a.statut === 'confirmee')
    .reduce((somme, a) => {
      const personne = personnes.find((p) => p.id === a.personneId);
      return personne ? somme + heuresAffectation(a, personne, ctx) : somme;
    }, 0);
}

/** Nouvelle liste triée par date de début (puis de fin), sans modifier l'originale. */
export function trierParDateDebut(taches: Tache[]): Tache[] {
  return [...taches].sort((a, b) => a.dateDebut.localeCompare(b.dateDebut) || a.dateFin.localeCompare(b.dateFin));
}

export function nomTacheValide(nom: string): boolean {
  return nom.trim().length > 0 && nom.length <= LONGUEUR_NOM_MAX;
}

export function heuresEstimeesValides(heures: number): boolean {
  return Number.isFinite(heures) && heures >= 0;
}

/** Tâches du même projet pouvant être choisies comme prédécesseurs, hors la tâche elle-même. */
export function predecesseursPossibles(tacheId: Id | null, projetId: Id, taches: Tache[]): Tache[] {
  return taches.filter((t) => t.projetId === projetId && t.id !== tacheId);
}

/** Successeurs de la tâche supprimée, débarrassés de cette dépendance (les autres tâches ne sont pas renvoyées). */
export function retirerDependances(tacheId: Id, taches: Tache[]): Tache[] {
  return taches
    .filter((t) => t.predecesseurIds.includes(tacheId))
    .map((t) => ({ ...t, predecesseurIds: t.predecesseurIds.filter((id) => id !== tacheId) }));
}
