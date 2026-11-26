import { Id } from '../../core/domain/commun.model';
import { Personne } from '../../core/domain/personne.model';
import { Competence, Profil } from '../../core/domain/referentiel.model';
import { normaliser } from '../../core/utils/texte';

export { initiales } from '../../shared/ui/avatar';

export interface CriteresPersonnes {
  recherche: string;
  equipeIds: Id[];
  lieuIds: Id[];
  profilIds: Id[];
  competenceIds: Id[];
  archives: boolean;
}

export const CRITERES_VIDES: CriteresPersonnes = {
  recherche: '', equipeIds: [], lieuIds: [], profilIds: [], competenceIds: [], archives: false,
};

const passe = (filtre: Id[], valeur: Id | null): boolean =>
  filtre.length === 0 || (valeur !== null && filtre.includes(valeur));

/**
 * Personnes correspondant aux critères, triées par nom. OU entre les valeurs d'un même filtre, ET entre filtres.
 * La recherche porte sur le nom, le profil et les compétences (jamais sur l'e-mail).
 */
export function filtrerPersonnes(
  personnes: Personne[],
  criteres: CriteresPersonnes,
  referentiels: { profils: Profil[]; competences: Competence[] },
): Personne[] {
  const recherche = normaliser(criteres.recherche);
  const nomProfil = new Map(referentiels.profils.map((p) => [p.id, normaliser(p.nom)]));
  const nomCompetence = new Map(referentiels.competences.map((c) => [c.id, normaliser(c.nom)]));

  const correspond = (p: Personne): boolean => {
    if (p.archive && !criteres.archives) return false;
    if (!passe(criteres.equipeIds, p.equipeId) || !passe(criteres.lieuIds, p.lieuId)) return false;
    if (!passe(criteres.profilIds, p.profilId)) return false;
    if (criteres.competenceIds.length > 0 && !criteres.competenceIds.some((id) => p.competenceIds.includes(id))) {
      return false;
    }
    if (recherche === '') return true;
    const champs = [
      normaliser(p.nom),
      nomProfil.get(p.profilId) ?? '',
      ...p.competenceIds.map((id) => nomCompetence.get(id) ?? ''),
    ];
    return champs.some((c) => c.includes(recherche));
  };

  return personnes.filter(correspond).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Vrai si l'e-mail (casse et espaces ignorés) est déjà porté par une autre personne, archivée ou non. */
export function emailDejaUtilise(email: string, personnes: Personne[], idIgnore?: Id): boolean {
  const cible = email.trim().toLowerCase();
  return personnes.some((p) => p.id !== idIgnore && p.email.trim().toLowerCase() === cible);
}

export function heuresParJourValides(heures: number): boolean {
  return Number.isFinite(heures) && heures >= 0.5 && heures <= 24;
}
