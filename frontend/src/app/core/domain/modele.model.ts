import { Id } from './commun.model';

/**
 * F29 — Modèle de projet. Aucune date : uniquement des décalages en jours calendaires
 * depuis le jour de début du projet (0 = jour de début) et des durées en jours calendaires (≥ 1, bornes incluses).
 * Les références internes (phase d'une tâche, prédécesseurs) passent par des clés locales au modèle.
 */
export interface ModelePhase {
  cle: string;
  nom: string;
  couleur: string;
  decalageJours: number;
  dureeJours: number;
  budgetHeures: number | null;
}

export interface ModeleJalon {
  nom: string;
  decalageJours: number;
}

export interface ModeleTache {
  cle: string;
  nom: string;
  phaseCle: string | null;
  decalageJours: number;
  dureeJours: number;
  heuresEstimees: number;
  predecesseurCles: string[];
}

export interface ModeleProjet {
  id: Id;
  nom: string;
  description: string;
  dureeJours: number;
  phases: ModelePhase[];
  jalons: ModeleJalon[];
  taches: ModeleTache[];
}
