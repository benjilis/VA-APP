import { Id, IsoDate } from './commun.model';

export interface Competence { id: Id; nom: string; }
export interface Profil { id: Id; nom: string; competenceIds: Id[]; }
/** Référentiel fixe du jeu de démo, sans écran de gestion. */
export interface Equipe { id: Id; nom: string; }
export interface Lieu { id: Id; nom: string; }
export interface JourFerie { id: Id; lieuId: Id; date: IsoDate; libelle: string; }
