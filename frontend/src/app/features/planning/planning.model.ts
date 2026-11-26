import { Id, IsoDate } from '../../core/domain/commun.model';
import { Parametres } from '../../core/domain/parametres.model';
import { Personne } from '../../core/domain/personne.model';
import { Affectation, Conge } from '../../core/domain/planning.model';
import { Projet, Tache } from '../../core/domain/projet.model';
import { Competence, JourFerie, Profil } from '../../core/domain/referentiel.model';

export type VuePlanning = 'semaine' | 'mois';

export interface DonneesPlanning {
  personnes: Personne[];
  projets: Projet[];
  profils: Profil[];
  competences: Competence[];
  affectations: Affectation[];
  conges: Conge[];
  joursFeries: JourFerie[];
  parametres: Parametres;
  /** Tâches des projets : sert au libellé d'un bloc dont l'affectation n'a pas de libellé propre. */
  taches?: Tache[];
}

export interface CelluleCible {
  personneId: Id;
  date: IsoDate;
}
