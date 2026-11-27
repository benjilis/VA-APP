/** Valeurs de référence (section 4 du cahier des charges). */
export const JOURS_OUVRES: readonly number[] = [1, 2, 3, 4, 5];
export const HEURES_JOUR_DEFAUT = 7;
export const TAUX_UTILISATION_CIBLE = 80;
export const SEUIL_SOUS_UTILISATION = 50;
export const HEURES_AFFECTATION_MIN = 0.25;
export const HEURES_AFFECTATION_MAX = 24;
export const LONGUEUR_NOM_MAX = 200;
export const LONGUEUR_NOTE_MAX = 2000;
export const NB_COULEURS_PROJET = 12;
export const MOCK_LATENCE_MS = 300;
export const MOCK_CLE_STOCKAGE = 'planif.mock-db.v1';
export const SEED_NB_PERSONNES = 12;
export const SEED_NB_PROJETS = 6;
export const VUE_SEMAINE_JOURS = 7;
export const RECHERCHE_DEBOUNCE_MS = 250;
export const DEVISE = 'EUR';
export const LARGEUR_MIN_PX = 1280;
export const PERF_NB_PERSONNES = 50;
export const PERF_NB_JOURS = 31;
export const PERF_RENDU_MAX_MS = 1000;
/** Échelles de la vue Gantt (F25) et largeur d'un jour en px, alignées par index. */
export const GANTT_ZOOMS = ['Jour', 'Semaine', 'Mois'] as const;
export const GANTT_LARGEUR_JOUR_PX = [32, 12, 4] as const;

/**
 * Palette des projets (docs/DESIGN.md). Teintes réparties sur le cercle chromatique ;
 * chacune atteint un contraste AA (>= 4,5:1) avec la couleur de texte de TEXTE_SUR_COULEUR.
 */
export const PALETTE_PROJETS: readonly string[] = [
  '#0B7A75', // Sarcelle
  '#2F5FD0', // Cobalt
  '#7A3FB5', // Violet
  '#B8337A', // Prune
  '#C2410C', // Brique
  '#996300', // Ocre
  '#3F7D20', // Vert
  '#F0746E', // Corail
  '#F2B632', // Ambre
  '#7CC6A4', // Menthe
  '#6FB1F0', // Ciel
  '#B9A0F0', // Lavande
];

const TEXTE_CLAIR = '#FFFFFF';
const TEXTE_SOMBRE = '#14232A';

/** Couleur de texte (contraste AA) à utiliser sur chaque couleur de PALETTE_PROJETS (clé en majuscules). */
export const TEXTE_SUR_COULEUR: Record<string, string> = {
  '#0B7A75': TEXTE_CLAIR, // 5,18:1
  '#2F5FD0': TEXTE_CLAIR, // 5,72:1
  '#7A3FB5': TEXTE_CLAIR, // 6,55:1
  '#B8337A': TEXTE_CLAIR, // 5,54:1
  '#C2410C': TEXTE_CLAIR, // 5,18:1
  '#996300': TEXTE_CLAIR, // 5,07:1
  '#3F7D20': TEXTE_CLAIR, // 5,04:1
  '#F0746E': TEXTE_SOMBRE, // 5,70:1
  '#F2B632': TEXTE_SOMBRE, // 8,83:1
  '#7CC6A4': TEXTE_SOMBRE, // 8,03:1
  '#6FB1F0': TEXTE_SOMBRE, // 7,08:1
  '#B9A0F0': TEXTE_SOMBRE, // 7,17:1
};

/** Texte lisible sur une couleur de projet (blanc par défaut pour une couleur hors palette). */
export function texteSurCouleur(couleur: string): string {
  return TEXTE_SUR_COULEUR[couleur.toUpperCase()] ?? TEXTE_CLAIR;
}

/** Longueur maximale du nom d'un modèle de projet (F29). */
export const MODELE_NOM_MAX = 200;

/** Écart (en % du planifié) au-delà duquel une ligne « planifié vs réalisé » est en alerte (F28, hypothèse H9). */
export const ECART_REALISE_ALERTE_PCT = 10;
