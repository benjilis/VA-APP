import { ContexteCapacite, capaciteJour } from '../../../core/capacity';
import { Id, IsoDate } from '../../../core/domain/commun.model';
import { HEURES_AFFECTATION_MAX, HEURES_AFFECTATION_MIN } from '../../../core/domain/constantes';
import { Personne } from '../../../core/domain/personne.model';
import { Affectation, StatutAffectation } from '../../../core/domain/planning.model';
import { StatutProjet } from '../../../core/domain/projet.model';
import { joursEntre } from '../../../core/utils/dates';

/** Valeurs saisies dans le dialogue, avant enregistrement. */
export interface BrouillonAffectation {
  id?: Id;
  personneId: Id;
  dateDebut: IsoDate;
  dateFin: IsoDate;
  heuresParJour: number;
  statut: StatutAffectation;
}

/** F09-C2 : entre 0,25 et 24 h, par pas de 0,25 h. */
export function heuresValides(h: number): boolean {
  if (!Number.isFinite(h) || h < HEURES_AFFECTATION_MIN || h > HEURES_AFFECTATION_MAX) return false;
  const pas = h / HEURES_AFFECTATION_MIN;
  return Math.abs(pas - Math.round(pas)) < 1e-9;
}

/** F09-C6 : la fin est postérieure ou égale au début. */
export function datesValides(debut: IsoDate, fin: IsoDate): boolean {
  return fin >= debut;
}

/** F09, cas limite : la période déborde des dates du projet (bornes incluses). */
export function sortDesDatesDuProjet(
  b: Pick<BrouillonAffectation, 'dateDebut' | 'dateFin'>,
  projet: { dateDebut: IsoDate; dateFin: IsoDate },
): boolean {
  return b.dateDebut < projet.dateDebut || b.dateFin > projet.dateFin;
}

/** F10, cas limite : un projet provisoire propose des affectations provisoires. */
export function statutParDefaut(projet: { statut: StatutProjet }): StatutAffectation {
  return projet.statut === 'provisoire' ? 'provisoire' : 'confirmee';
}

/**
 * F09-C3 : jours de la période du brouillon où le confirmé total dépasse la capacité.
 * Un brouillon provisoire ne met jamais en surallocation (F08-C5).
 */
export function joursEnSurallocation(
  b: BrouillonAffectation,
  personne: Personne,
  ctx: ContexteCapacite,
): IsoDate[] {
  if (b.statut === 'provisoire') return [];
  const brouillon: Affectation = {
    id: b.id ?? '__brouillon__', personneId: b.personneId, projetId: '', phaseId: null, tacheId: null, libelle: null,
    dateDebut: b.dateDebut, dateFin: b.dateFin, heuresParJour: b.heuresParJour, statut: b.statut, note: '',
  };
  const contexte: ContexteCapacite = {
    ...ctx,
    affectations: [...ctx.affectations.filter((a) => a.id !== b.id), brouillon],
  };
  return joursEntre(b.dateDebut, b.dateFin).filter((date) => capaciteJour(personne, date, contexte).surallocation);
}
