import { ContexteCapacite, capacitePeriode } from '../../../../../core/capacity';
import { IsoDate } from '../../../../../core/domain/commun.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation, SaisieTemps } from '../../../../../core/domain/planning.model';
import { Jalon, Projet, Tache } from '../../../../../core/domain/projet.model';
import { ajouterJours } from '../../../../../core/utils/dates';
import { syntheseBudget } from '../budget/budget-projet.regles';

/** Horizon des jalons à venir, en jours (F22-C1). */
export const HORIZON_JALONS_JOURS = 14;

/** Contenu calculé du rapport de la semaine (F22-C1). */
export interface ContenuRapport {
  semaine: IsoDate;
  tachesTerminees: Tache[];
  tachesEnCours: Tache[];
  jalonsAVenir: Jalon[];
  jalonsEnRetard: Jalon[];
  /** Entier arrondi ; null sans budget. */
  pourcentageBudgetConsomme: number | null;
  heuresPlanifiees: number;
  heuresRealisees: number;
  vide: boolean;
}

const parDate = <T>(cle: (x: T) => string) => (a: T, b: T): number => cle(a).localeCompare(cle(b));

export function contenuRapport(
  projet: Projet,
  semaine: IsoDate,
  taches: Tache[],
  jalons: Jalon[],
  affectations: Affectation[],
  saisies: SaisieTemps[],
  personnes: Personne[],
  ctx: ContexteCapacite,
  aujourdhui: IsoDate,
): ContenuRapport {
  const finSemaine = ajouterJours(semaine, 6);
  const duProjet = taches.filter((t) => t.projetId === projet.id);
  const tachesTerminees = duProjet
    .filter((t) => t.statut === 'terminee' && t.dateFin >= semaine && t.dateFin <= finSemaine)
    .sort(parDate((t) => t.dateFin));
  const tachesEnCours = duProjet
    .filter((t) => t.statut === 'en_cours' && t.dateDebut <= finSemaine && t.dateFin >= semaine)
    .sort(parDate((t) => t.dateFin));

  const horizon = ajouterJours(aujourdhui, HORIZON_JALONS_JOURS);
  const aVenir = jalons.filter((j) => j.projetId === projet.id && j.statut === 'a_venir');
  const jalonsAVenir = aVenir.filter((j) => j.date >= aujourdhui && j.date <= horizon).sort(parDate((j) => j.date));
  const jalonsEnRetard = aVenir.filter((j) => j.date < aujourdhui).sort(parDate((j) => j.date));

  const synthese = syntheseBudget(projet, personnes, affectations, saisies, ctx, aujourdhui);
  const consomme = projet.typeBudget === 'montant' ? synthese.realiseMontant : synthese.realiseHeures;
  const pourcentageBudgetConsomme =
    projet.typeBudget === 'aucun' || projet.budget === 0 ? null : Math.round((consomme / projet.budget) * 100);

  const confirmees = affectations.filter((a) => a.projetId === projet.id && a.statut === 'confirmee');
  const ctxProjet: ContexteCapacite = { ...ctx, affectations: confirmees };
  const heuresPlanifiees = personnes
    .filter((p) => confirmees.some((a) => a.personneId === p.id))
    .reduce((total, p) => total + capacitePeriode(p, semaine, finSemaine, ctxProjet).planifieConfirme, 0);
  const heuresRealisees = saisies
    .filter((s) => s.projetId === projet.id && s.date >= semaine && s.date <= finSemaine && s.date <= aujourdhui)
    .reduce((total, s) => total + s.heures, 0);

  return {
    semaine,
    tachesTerminees,
    tachesEnCours,
    jalonsAVenir,
    jalonsEnRetard,
    pourcentageBudgetConsomme,
    heuresPlanifiees,
    heuresRealisees,
    vide:
      tachesTerminees.length + tachesEnCours.length + jalonsAVenir.length + jalonsEnRetard.length === 0 &&
      heuresPlanifiees === 0 &&
      heuresRealisees === 0,
  };
}
