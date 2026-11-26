import { Id } from './commun.model';

export type TypePersonne = 'salarie' | 'freelance';

export interface Personne {
  id: Id;
  nom: string;
  email: string;
  profilId: Id;
  competenceIds: Id[];
  equipeId: Id | null;
  lieuId: Id | null;
  /** 0,5 à 24 */
  heuresParJour: number;
  /** en DEVISE */
  tauxHoraire: number | null;
  type: TypePersonne;
  archive: boolean;
}
