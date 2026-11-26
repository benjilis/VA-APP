import { Id, IsoDate } from '../../core/domain/commun.model';
import { LONGUEUR_NOM_MAX, LONGUEUR_NOTE_MAX } from '../../core/domain/constantes';
import { Projet, StatutProjet } from '../../core/domain/projet.model';
import { normaliser } from '../../core/utils/texte';

/** Nom déjà porté par un autre projet non archivé (casse, accents et espaces de bord ignorés). */
export function nomProjetEnDouble(nom: string, projets: Projet[], idExclu?: Id): boolean {
  const cherche = normaliser(nom);
  return projets.some((p) => p.statut !== 'archive' && p.id !== idExclu && normaliser(p.nom) === cherche);
}

export function nomProjetValide(nom: string): boolean {
  const taille = nom.trim().length;
  return taille > 0 && taille <= LONGUEUR_NOM_MAX;
}

/** La fin doit être postérieure ou égale au début (dates ISO comparables en texte). */
export function datesValides(debut: IsoDate, fin: IsoDate): boolean {
  return fin >= debut;
}

export function budgetValide(budget: number): boolean {
  return Number.isFinite(budget) && budget >= 0;
}

export function descriptionValide(description: string): boolean {
  return description.length <= LONGUEUR_NOTE_MAX;
}

/** `null` : tous les projets sauf les archivés ; sinon uniquement le statut demandé. */
export function filtrerParStatut(projets: Projet[], statut: StatutProjet | null): Projet[] {
  return projets.filter((p) => (statut === null ? p.statut !== 'archive' : p.statut === statut));
}
