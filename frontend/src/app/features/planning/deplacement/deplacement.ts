import { Id, IsoDate } from '../../../core/domain/commun.model';
import { Personne } from '../../../core/domain/personne.model';
import { Affectation } from '../../../core/domain/planning.model';
import { ajouterJours } from '../../../core/utils/dates';

const DECALAGE_MAX_JOURS = 365;

/** Décale début et fin de `jours` jours calendaires (durée et heures conservées) ; change de personne si fournie (F11-C2). */
export function decalerAffectation(a: Affectation, jours: number, personneId?: Id): Affectation {
  return {
    ...a,
    personneId: personneId ?? a.personneId,
    dateDebut: ajouterJours(a.dateDebut, jours),
    dateFin: ajouterJours(a.dateFin, jours),
  };
}

/** Renvoie uniquement les affectations sélectionnées, décalées (F11-C3). */
export function decalerSelection(affectations: Affectation[], ids: Id[], jours: number): Affectation[] {
  const retenues = new Set(ids);
  return affectations.filter((a) => retenues.has(a.id)).map((a) => decalerAffectation(a, jours));
}

/** Entier de -365 à 365 (F11-C3). */
export function joursDecalageValide(n: number): boolean {
  return Number.isInteger(n) && Math.abs(n) <= DECALAGE_MAX_JOURS;
}

/** Nouvelle date de fin ; `null` si elle précède le début (F11-C4). */
export function redimensionner(a: Affectation, nouvelleFin: IsoDate): Affectation | null {
  return nouvelleFin < a.dateDebut ? null : { ...a, dateFin: nouvelleFin };
}

/** Déposer sur une personne absente de la grille ou archivée est refusé. */
export function deplacementAutorise(personne: Personne | null | undefined): boolean {
  return !!personne && !personne.archive;
}
