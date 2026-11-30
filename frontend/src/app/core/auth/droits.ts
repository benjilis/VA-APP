import { Id } from '../domain/commun.model';
import { Personne } from '../domain/personne.model';
import { Projet } from '../domain/projet.model';
import { AppRole, AuthUser } from './auth.model';

/**
 * F24 — Matrice des droits (CDC, Notes de F24, hypothèse H8). Seule source des règles d'accès.
 * Les écrans n'implémentent aucune règle eux-mêmes : ils appellent `peut(...)` (ou DroitsService.peut).
 */
export type ActionDroit =
  | 'voir_montants'
  | 'modifier_projet'      // fiche, phases, jalons, tâches, baseline, rapport hebdo et affectations du projet
  | 'creer_projet'
  | 'saisir_pour_autrui'   // congés et temps d'une autre personne
  | 'approuver_conges'
  | 'gerer_referentiels'   // personnes, profils, compétences
  | 'acceder_parametres'
  | 'gerer_modeles'
  | 'creer_affectation'    // créer une affectation depuis le planning (sur un projet qu'on peut modifier)
  | 'voir_donnees_equipe'; // voir les chiffres des autres personnes (rapports) ; un membre ne voit que les siens

export interface ContexteDroit {
  /** Projet concerné (pour 'modifier_projet'). */
  projet?: Pick<Projet, 'chefDeProjetId'> | null;
  /** Fiche Personne de l'utilisateur connecté (rapprochée par e-mail), null si absente. */
  moi?: Pick<Personne, 'id'> | null;
}

export type RolePrincipal = AppRole;

/** Cumul des rôles : Admin > ProjectManager > Member. Rôle inconnu ou absent : Member (F24-C2). */
export function rolePrincipal(user: Pick<AuthUser, 'roles'> | null): RolePrincipal {
  const roles = user?.roles ?? [];
  if (roles.includes('Admin')) return 'Admin';
  if (roles.includes('ProjectManager')) return 'ProjectManager';
  return 'Member';
}

export const LIBELLE_ROLE: Record<RolePrincipal, string> = {
  Admin: 'Administrateur',
  ProjectManager: 'Chef de projet',
  Member: 'Membre',
};

export function peut(user: Pick<AuthUser, 'roles'> | null, action: ActionDroit, ctx: ContexteDroit = {}): boolean {
  const role = rolePrincipal(user);
  if (role === 'Admin') return true;
  const chef = role === 'ProjectManager';
  switch (action) {
    case 'voir_montants':
    case 'creer_projet':
    case 'approuver_conges':
    case 'gerer_modeles':
    case 'creer_affectation':
    case 'voir_donnees_equipe':
      return chef;
    case 'modifier_projet':
      return chef && estChefDe(ctx.projet ?? null, ctx.moi ?? null);
    case 'saisir_pour_autrui':
    case 'gerer_referentiels':
    case 'acceder_parametres':
      return false;
  }
}

/** F24-C3 : à la création d'un projet, un chef de projet (non administrateur) en devient le chef par défaut. */
export function devientChefALaCreation(user: Pick<AuthUser, 'roles'> | null): boolean {
  return rolePrincipal(user) === 'ProjectManager';
}

/** Un chef de projet sans fiche Personne n'est chef d'aucun projet (F24 cas limite). */
export function estChefDe(projet: Pick<Projet, 'chefDeProjetId'> | null, moi: Pick<Personne, 'id'> | null): boolean {
  return !!projet && !!moi && projet.chefDeProjetId === moi.id;
}

/**
 * Fiche Personne de l'utilisateur : par `personneId` quand le compte en porte un (mode api),
 * sinon rapprochée par e-mail sans tenir compte de la casse (mode mocks).
 */
export function ficheDe(user: (Pick<AuthUser, 'email'> & Partial<Pick<AuthUser, 'personneId'>>) | null, personnes: Personne[]): Personne | null {
  if (user?.personneId !== undefined) return personnes.find((p) => p.id === user.personneId) ?? null;
  const email = user?.email.trim().toLowerCase();
  if (!email) return null;
  return personnes.find((p) => p.email.trim().toLowerCase() === email) ?? null;
}

/** Vrai si l'utilisateur agit pour lui-même (congés, temps) ou a le droit d'agir pour autrui. */
export function peutSaisirPour(user: Pick<AuthUser, 'roles'> | null, moi: Pick<Personne, 'id'> | null, personneId: Id): boolean {
  return (!!moi && moi.id === personneId) || peut(user, 'saisir_pour_autrui');
}
