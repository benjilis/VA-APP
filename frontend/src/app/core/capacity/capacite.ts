import { Id, IsoDate } from '../domain/commun.model';
import { SEUIL_SOUS_UTILISATION } from '../domain/constantes';
import { Parametres } from '../domain/parametres.model';
import { Personne } from '../domain/personne.model';
import { Affectation, Conge } from '../domain/planning.model';
import { JourFerie } from '../domain/referentiel.model';
import { joursEntre, parseIso } from '../utils/dates';

/** Contrat F08 (docs/CONTRATS.md §6). */
export interface ContexteCapacite {
  parametres: Parametres;
  joursFeries: JourFerie[];
  conges: Conge[];
  affectations: Affectation[];
}
export type StatutCharge = 'surallocation' | 'sous_utilisation' | 'normal';
export interface CapaciteJour {
  date: IsoDate;
  capaciteBrute: number;
  planifieConfirme: number;
  planifieProvisoire: number;
  surallocation: boolean;
}
export interface CapacitePeriode {
  personneId: Id;
  jours: CapaciteJour[];
  capaciteBrute: number;
  capaciteNette: number;
  planifieConfirme: number;
  planifieProvisoire: number;
  heuresConge: number;
  tauxUtilisation: number | null;
  statut: StatutCharge;
}

/** Données d'une personne, filtrées une fois pour éviter de reparcourir tout le contexte à chaque jour. */
interface DonneesPersonne {
  personne: Personne;
  parametres: Parametres;
  feries: Set<IsoDate>;
  conges: Conge[];
  affectations: Affectation[];
}

function donneesPersonne(personne: Personne, ctx: ContexteCapacite): DonneesPersonne {
  return {
    personne,
    parametres: ctx.parametres,
    feries: new Set(
      ctx.joursFeries.filter((f) => f.lieuId === personne.lieuId).map((f) => f.date),
    ),
    // F17-C3 : seuls les congés approuvés comptent.
    conges: ctx.conges.filter((c) => c.personneId === personne.id && c.statut === 'approuve'),
    affectations: ctx.affectations.filter((a) => a.personneId === personne.id),
  };
}

/** 1 = lundi ... 7 = dimanche (convention de Parametres.joursOuvres). */
function numeroJourSemaine(date: IsoDate): number {
  return parseIso(date).getDay() || 7;
}

function estTravaille(d: DonneesPersonne, date: IsoDate): boolean {
  return d.parametres.joursOuvres.includes(numeroJourSemaine(date)) && !d.feries.has(date);
}

function congesDuJour(d: DonneesPersonne, date: IsoDate): Conge[] {
  return d.conges.filter((c) => c.dateDebut <= date && date <= c.dateFin);
}

function estCongeTotal(d: DonneesPersonne, date: IsoDate): boolean {
  return congesDuJour(d, date).some((c) => c.heuresParJour === null);
}

function heuresCongePartiel(d: DonneesPersonne, date: IsoDate): number {
  return congesDuJour(d, date).reduce((somme, c) => somme + (c.heuresParJour ?? 0), 0);
}

function capaciteBruteJour(d: DonneesPersonne, date: IsoDate): number {
  if (!estTravaille(d, date) || estCongeTotal(d, date)) return 0;
  return Math.max(0, d.personne.heuresParJour - heuresCongePartiel(d, date));
}

function planifieJour(d: DonneesPersonne, date: IsoDate, statut: Affectation['statut']): number {
  if (!estTravaille(d, date) || estCongeTotal(d, date)) return 0;
  return d.affectations
    .filter((a) => a.statut === statut && a.dateDebut <= date && date <= a.dateFin)
    .reduce((somme, a) => somme + a.heuresParJour, 0);
}

function jourDepuis(d: DonneesPersonne, date: IsoDate): CapaciteJour {
  const capaciteBrute = capaciteBruteJour(d, date);
  const planifieConfirme = planifieJour(d, date, 'confirmee');
  return {
    date,
    capaciteBrute,
    planifieConfirme,
    planifieProvisoire: planifieJour(d, date, 'provisoire'),
    surallocation: planifieConfirme > capaciteBrute,
  };
}

function somme(valeurs: number[]): number {
  return valeurs.reduce((total, v) => total + v, 0);
}

function statutPeriode(jours: CapaciteJour[], taux: number | null): StatutCharge {
  if (jours.some((j) => j.surallocation)) return 'surallocation';
  if (taux !== null && taux < SEUIL_SOUS_UTILISATION) return 'sous_utilisation';
  return 'normal';
}

export function capaciteJour(personne: Personne, date: IsoDate, ctx: ContexteCapacite): CapaciteJour {
  return jourDepuis(donneesPersonne(personne, ctx), date);
}

export function capacitePeriode(
  personne: Personne,
  debut: IsoDate,
  fin: IsoDate,
  ctx: ContexteCapacite,
): CapacitePeriode {
  const donnees = donneesPersonne(personne, ctx);
  const dates = joursEntre(debut, fin);
  const jours = dates.map((date) => jourDepuis(donnees, date));
  const capaciteBrute = somme(jours.map((j) => j.capaciteBrute));
  const planifieConfirme = somme(jours.map((j) => j.planifieConfirme));
  const taux = capaciteBrute > 0 ? Math.round((planifieConfirme / capaciteBrute) * 100) : null;
  // Heures retirées par les congés sur les jours ouvrés non fériés.
  const heuresConge = somme(
    dates
      .filter((date) => estTravaille(donnees, date))
      .map((date) => personne.heuresParJour - capaciteBruteJour(donnees, date)),
  );
  return {
    personneId: personne.id,
    jours,
    capaciteBrute,
    capaciteNette: (capaciteBrute * ctx.parametres.tauxUtilisationCible) / 100,
    planifieConfirme,
    planifieProvisoire: somme(jours.map((j) => j.planifieProvisoire)),
    heuresConge,
    tauxUtilisation: taux,
    statut: statutPeriode(jours, taux),
  };
}

/** Total sur la période de l'affectation, quel que soit son statut. */
export function heuresAffectation(a: Affectation, personne: Personne, ctx: ContexteCapacite): number {
  const donnees = donneesPersonne(personne, ctx);
  return joursEntre(a.dateDebut, a.dateFin)
    .filter((date) => estTravaille(donnees, date) && !estCongeTotal(donnees, date))
    .length * a.heuresParJour;
}
