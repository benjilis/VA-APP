/* eslint-disable @typescript-eslint/no-unused-vars -- squelette de contrat, à retirer à l'implémentation (vague 1) */
import { IsoDate, Id } from '../domain/commun.model';
import { Parametres } from '../domain/parametres.model';
import { Personne } from '../domain/personne.model';
import { Affectation, Conge } from '../domain/planning.model';
import { JourFerie } from '../domain/referentiel.model';

/** Contrat F08 (docs/CONTRATS.md §6). Squelette : implémenté en vague 1. */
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

export function capaciteJour(_personne: Personne, _date: IsoDate, _ctx: ContexteCapacite): CapaciteJour {
  throw new Error('non implémenté');
}
export function capacitePeriode(_personne: Personne, _debut: IsoDate, _fin: IsoDate, _ctx: ContexteCapacite): CapacitePeriode {
  throw new Error('non implémenté');
}
export function heuresAffectation(_a: Affectation, _personne: Personne, _ctx: ContexteCapacite): number {
  throw new Error('non implémenté');
}
