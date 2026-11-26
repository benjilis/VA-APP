import { Id, IsoDate } from './commun.model';

export type StatutAffectation = 'confirmee' | 'provisoire';

export interface Affectation {
  id: Id;
  personneId: Id;
  projetId: Id;
  phaseId: Id | null;
  tacheId: Id | null;
  libelle: string | null;
  dateDebut: IsoDate;
  dateFin: IsoDate;
  /** HEURES_AFFECTATION_MIN à HEURES_AFFECTATION_MAX */
  heuresParJour: number;
  statut: StatutAffectation;
  note: string;
}

export type TypeConge = 'conges_payes' | 'maladie' | 'autre';
export type StatutConge = 'en_attente' | 'approuve' | 'refuse';

export interface Conge {
  id: Id;
  personneId: Id;
  type: TypeConge;
  dateDebut: IsoDate;
  dateFin: IsoDate;
  /** null = journée entière */
  heuresParJour: number | null;
  statut: StatutConge;
  note: string;
  motifRefus: string | null;
}

export interface SaisieTemps {
  id: Id;
  personneId: Id;
  projetId: Id;
  affectationId: Id | null;
  date: IsoDate;
  heures: number;
}
