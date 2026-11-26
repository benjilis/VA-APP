import { StatutTache } from '../../../../../core/domain/projet.model';

export const LIBELLES_STATUT_TACHE: Record<StatutTache, string> = {
  a_faire: 'À faire',
  en_cours: 'En cours',
  terminee: 'Terminée',
};

export const STATUTS_TACHE: StatutTache[] = ['a_faire', 'en_cours', 'terminee'];
