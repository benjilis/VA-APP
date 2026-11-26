import { Id, IsoDate } from './commun.model';

export type StatutProjet = 'provisoire' | 'confirme' | 'termine' | 'archive';
export type TypeBudget = 'aucun' | 'heures' | 'montant';

export interface Projet {
  id: Id;
  nom: string;
  client: string;
  /** Une valeur de PALETTE_PROJETS. */
  couleur: string;
  chefDeProjetId: Id | null;
  statut: StatutProjet;
  dateDebut: IsoDate;
  dateFin: IsoDate;
  typeBudget: TypeBudget;
  /** Heures ou montant selon typeBudget, 0 si 'aucun'. */
  budget: number;
  facturable: boolean;
  description: string;
}

export interface Phase {
  id: Id;
  projetId: Id;
  nom: string;
  dateDebut: IsoDate;
  dateFin: IsoDate;
  couleur: string;
  budgetHeures: number | null;
}

export type StatutJalon = 'a_venir' | 'atteint' | 'manque';

export interface Jalon {
  id: Id;
  projetId: Id;
  nom: string;
  date: IsoDate;
  statut: StatutJalon;
}

export type StatutTache = 'a_faire' | 'en_cours' | 'terminee';

export interface Tache {
  id: Id;
  projetId: Id;
  phaseId: Id | null;
  nom: string;
  personneId: Id | null;
  dateDebut: IsoDate;
  dateFin: IsoDate;
  heuresEstimees: number;
  statut: StatutTache;
  /** Dépendances fin -> début, même projet. */
  predecesseurIds: Id[];
}

export interface Baseline {
  id: Id;
  projetId: Id;
  dateCreation: IsoDate;
  projet: { dateDebut: IsoDate; dateFin: IsoDate; heures: number };
  phases: { phaseId: Id; nom: string; dateDebut: IsoDate; dateFin: IsoDate; heures: number }[];
  taches: { tacheId: Id; nom: string; dateDebut: IsoDate; dateFin: IsoDate; heures: number }[];
}

export interface RapportHebdo {
  id: Id;
  projetId: Id;
  /** Lundi de la semaine. */
  semaine: IsoDate;
  risques: string;
  actions: string;
}
