export interface Parametres {
  /** 1 = lundi ... 7 = dimanche */
  joursOuvres: number[];
  heuresParJourDefaut: number;
  /** 1 à 100 */
  tauxUtilisationCible: number;
}
