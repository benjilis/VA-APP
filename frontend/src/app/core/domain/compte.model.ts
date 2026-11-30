import { Id } from './commun.model';

/** Rôle d'un compte, tel que renvoyé par l'API. */
export type RoleCompte = 'admin' | 'chef_de_projet' | 'membre';

export const ROLES_COMPTE: readonly RoleCompte[] = ['admin', 'chef_de_projet', 'membre'];

export const LIBELLE_ROLE_COMPTE: Record<RoleCompte, string> = {
  admin: 'Administrateur',
  chef_de_projet: 'Chef de projet',
  membre: 'Membre',
};

/** Compte de connexion (mode api uniquement). Le hash du mot de passe n'est jamais exposé. */
export interface Compte {
  id: Id;
  identifiant: string;
  role: RoleCompte;
  /** Fiche Personne liée (facultative). */
  personneId: Id | null;
  actif: boolean;
  doitChangerMotDePasse: boolean;
}

/** Corps de création d'un compte. */
export interface NouveauCompte {
  identifiant: string;
  /** Mot de passe provisoire (≥ 12 caractères) : le compte devra le changer. */
  motDePasse: string;
  role: RoleCompte;
  personneId: Id | null;
}

/** Corps de modification d'un compte (l'identifiant ne change pas). */
export interface ModificationCompte {
  role: RoleCompte;
  personneId: Id | null;
  actif: boolean;
}

/** Longueur minimale d'un mot de passe (contrat API §2.3). */
export const MOT_DE_PASSE_MIN = 12;
export const MESSAGE_MOT_DE_PASSE_COURT = `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`;
