import { ContexteCapacite } from '../../core/capacity';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { Parametres } from '../../core/domain/parametres.model';
import { Personne } from '../../core/domain/personne.model';
import { Conge } from '../../core/domain/planning.model';
import { joursEntre, parseIso } from '../../core/utils/dates';

export interface CongeCandidat {
  id?: Id;
  personneId: Id;
  dateDebut: IsoDate;
  dateFin: IsoDate;
}

/** F17-C4 : vrai si un autre congé non refusé de la même personne couvre au moins un jour de la période (bornes incluses). */
export function chevaucheUnCongeExistant(candidat: CongeCandidat, conges: Conge[]): boolean {
  return conges.some(
    (c) =>
      c.personneId === candidat.personneId &&
      c.statut !== 'refuse' &&
      c.id !== candidat.id &&
      c.dateDebut <= candidat.dateFin &&
      candidat.dateDebut <= c.dateFin,
  );
}

function estJourOuvre(date: IsoDate, parametres: Parametres): boolean {
  return parametres.joursOuvres.includes(parseIso(date).getDay() || 7);
}

/** F17 : la période contient-elle au moins un jour ouvré des paramètres (les fériés ne comptent pas ici) ? */
export function contientUnJourOuvre(dateDebut: IsoDate, dateFin: IsoDate, parametres: Parametres): boolean {
  return joursEntre(dateDebut, dateFin).some((d) => estJourOuvre(d, parametres));
}

/** Jours ouvrés non fériés (lieu de la personne) de la période du congé. */
function joursTravailles(conge: Conge, personne: Personne, ctx: ContexteCapacite): IsoDate[] {
  const feries = new Set(ctx.joursFeries.filter((f) => f.lieuId === personne.lieuId).map((f) => f.date));
  return joursEntre(conge.dateDebut, conge.dateFin).filter((d) => estJourOuvre(d, ctx.parametres) && !feries.has(d));
}

/** F17-C1 : durée du congé en heures. */
export function dureeConge(conge: Conge, personne: Personne, ctx: ContexteCapacite): number {
  return joursTravailles(conge, personne, ctx).length * (conge.heuresParJour ?? personne.heuresParJour);
}

/** F18-C4 : heures d'affectations confirmées de la personne sur les jours travaillés du congé. */
export function heuresPlanifieesPendant(conge: Conge, personne: Personne, ctx: ContexteCapacite): number {
  const affectations = ctx.affectations.filter((a) => a.personneId === personne.id && a.statut === 'confirmee');
  return joursTravailles(conge, personne, ctx).reduce(
    (total, jour) =>
      total + affectations.filter((a) => a.dateDebut <= jour && jour <= a.dateFin).reduce((s, a) => s + a.heuresParJour, 0),
    0,
  );
}

/** F18-C1 : nombre de congés en attente d'approbation. */
export function nombreEnAttente(conges: Conge[]): number {
  return conges.filter((c) => c.statut === 'en_attente').length;
}
