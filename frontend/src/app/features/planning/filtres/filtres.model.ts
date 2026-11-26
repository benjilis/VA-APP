import { StatutCharge } from '../../../core/capacity';
import { Id } from '../../../core/domain/commun.model';

/** Critères de filtrage du planning (F12) : OU dans un même filtre, ET entre filtres. */
export interface CriteresPlanning {
  recherche: string;
  projetIds: Id[];
  equipeIds: Id[];
  lieuIds: Id[];
  profilIds: Id[];
  competenceIds: Id[];
  charges: StatutCharge[];
  monPlanning: boolean;
}

export interface OptionFiltre {
  id: Id;
  nom: string;
}

/** Listes proposées dans les filtres. */
export interface ReferentielsFiltres {
  projets: OptionFiltre[];
  equipes: OptionFiltre[];
  lieux: OptionFiltre[];
  profils: OptionFiltre[];
  competences: OptionFiltre[];
}

export function criteresVides(): CriteresPlanning {
  return {
    recherche: '', projetIds: [], equipeIds: [], lieuIds: [], profilIds: [], competenceIds: [], charges: [], monPlanning: false,
  };
}
