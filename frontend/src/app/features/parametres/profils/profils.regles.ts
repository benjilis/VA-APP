import { Id } from '../../../core/domain/commun.model';
import { Personne } from '../../../core/domain/personne.model';
import { Profil } from '../../../core/domain/referentiel.model';
import { normaliser } from '../../../core/utils/texte';

/** Vrai si `nom` existe déjà (casse, accents et espaces ignorés) parmi `existants`, sauf l'élément `idIgnore`. */
export function nomEnDouble(nom: string, existants: { id: Id; nom: string }[], idIgnore?: Id): boolean {
  const cible = normaliser(nom);
  return existants.some((e) => e.id !== idIgnore && normaliser(e.nom) === cible);
}

/** Sépare les compétences d'une personne entre celles du profil et les autres (ordre conservé). */
export function repartirCompetences(
  profil: Profil | undefined,
  competenceIds: Id[],
): { duProfil: Id[]; autres: Id[] } {
  const duProfil: Id[] = [];
  const autres: Id[] = [];
  for (const id of competenceIds) (profil?.competenceIds.includes(id) ? duProfil : autres).push(id);
  return { duProfil, autres };
}

export function nbPersonnesDuProfil(profilId: Id, personnes: Personne[]): number {
  return personnes.filter((p) => p.profilId === profilId).length;
}

export function nbPersonnesAvecCompetence(competenceId: Id, personnes: Personne[]): number {
  return personnes.filter((p) => p.competenceIds.includes(competenceId)).length;
}

export function nbProfilsAvecCompetence(competenceId: Id, profils: Profil[]): number {
  return profils.filter((p) => p.competenceIds.includes(competenceId)).length;
}
