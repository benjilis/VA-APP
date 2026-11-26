import { StatutCharge } from '../../../core/capacity';
import { Id, IsoDate } from '../../../core/domain/commun.model';
import { Affectation } from '../../../core/domain/planning.model';
import { CelluleCible } from '../planning.model';

export interface Colonne {
  date: IsoDate;
  jourSemaine: string;
  numero: string;
  mois: string;
  nonOuvre: boolean;
  aujourdhui: boolean;
  /** Libellés des jours fériés (tous lieux) : affichés au survol de l'en-tête. */
  titre: string | null;
}

export interface Cellule {
  date: IsoDate;
  colonne: number;
  nonOuvre: boolean;
  aujourdhui: boolean;
  ferie: boolean;
  surallocation: boolean;
}

export interface Bloc {
  affectation: Affectation;
  piste: number;
  debutIndex: number;
  finIndex: number;
  tronqueAvant: boolean;
  tronqueApres: boolean;
  provisoire: boolean;
  projet: string;
  libelle: string | null;
  heures: string;
  couleur: string;
  texte: string;
  titre: string;
}

export interface BlocConge {
  id: Id;
  debutIndex: number;
  finIndex: number;
  attente: boolean;
  texte: string;
}

export interface Ligne {
  id: Id;
  nom: string;
  initiales: string;
  profil: string;
  competences: string[];
  statut: StatutCharge;
  total: string;
  taux: string;
  surcharge: boolean;
  sousUtilisation: boolean;
  provisoires: string | null;
  nbPistes: number;
  cellules: Cellule[];
  blocs: Bloc[];
  conges: BlocConge[];
}

export type CibleMenu = { type: 'affectation'; affectation: Affectation } | { type: 'cellule'; cellule: CelluleCible };
