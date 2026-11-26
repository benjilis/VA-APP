import { Id, IsoDate } from '../../core/domain/commun.model';
import { Personne } from '../../core/domain/personne.model';
import { JourFerie, Lieu } from '../../core/domain/referentiel.model';
import { normaliser } from '../../core/utils/texte';

/** Au moins un jour, chaque numéro entre 1 (lundi) et 7 (dimanche). */
export function joursOuvresValides(jours: number[]): boolean {
  return jours.length > 0 && jours.every((j) => Number.isInteger(j) && j >= 1 && j <= 7);
}

export function tauxUtilisationValide(taux: number): boolean {
  return Number.isFinite(taux) && taux >= 1 && taux <= 100;
}

export function heuresParJourDefautValides(heures: number): boolean {
  return Number.isFinite(heures) && heures >= 0.5 && heures <= 24;
}

/** Un jour férié existe déjà à cette date pour ce lieu (hors `idExclu`, le jour férié modifié). */
export function ferieEnDouble(date: IsoDate, lieuId: Id, feries: JourFerie[], idExclu?: Id): boolean {
  return feries.some((f) => f.lieuId === lieuId && f.date === date && f.id !== idExclu);
}

/** Personnes rattachées au lieu, archivées comprises. */
export function nbPersonnesDuLieu(lieuId: Id, personnes: Personne[]): number {
  return personnes.filter((p) => p.lieuId === lieuId).length;
}

/** Nom déjà porté par un autre lieu (casse, accents et espaces de bord ignorés). */
export function nomLieuEnDouble(nom: string, lieux: Lieu[], idExclu?: Id): boolean {
  const cherche = normaliser(nom);
  return lieux.some((l) => l.id !== idExclu && normaliser(l.nom) === cherche);
}
