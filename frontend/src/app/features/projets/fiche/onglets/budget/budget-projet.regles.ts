import { ContexteCapacite, capacitePeriode, heuresAffectation } from '../../../../../core/capacity';
import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation, SaisieTemps } from '../../../../../core/domain/planning.model';
import { Phase, Projet } from '../../../../../core/domain/projet.model';
import { ajouterJours, lundiDe } from '../../../../../core/utils/dates';

/** Synthèse du budget d'un projet (F21-C1, F21-C4). Pas de conversion heures / montant : l'unité absente du budget vaut null. */
export interface SyntheseBudget {
  aucunBudget: boolean;
  budgetHeures: number | null;
  budgetMontant: number | null;
  planifieHeures: number;
  planifieMontant: number;
  realiseHeures: number;
  realiseMontant: number;
  resteHeures: number | null;
  resteMontant: number | null;
  depasse: boolean;
  tauxManquant: boolean;
}

/** Ligne des tableaux de détail par phase ou par personne (F21-C2). */
export interface LigneBudget {
  cle: string;
  libelle: string;
  budgetHeures: number | null;
  planifieHeures: number;
  planifieMontant: number;
  realiseHeures: number;
  realiseMontant: number;
  resteHeures: number | null;
  tauxManquant: boolean;
}

/** Point du graphique cumulatif (F21-C3), en heures ou en devise selon le type de budget. */
export interface PointCumule {
  semaine: IsoDate;
  budget: number;
  planifieCumule: number;
  realiseCumule: number;
}

export const CLE_SANS_PHASE = 'sans-phase';

/** Heures d'un fait (affectation confirmée ou saisie) rattaché à une personne et à une clé de phase. */
interface Fait {
  personne: Personne;
  phaseCle: string;
  planifie: number;
  realise: number;
}

function personnesParId(personnes: Personne[]): Map<Id, Personne> {
  return new Map(personnes.map((p) => [p.id, p]));
}

function faits(
  projet: Projet,
  personnes: Personne[],
  affectations: Affectation[],
  saisies: SaisieTemps[],
  ctx: ContexteCapacite,
  aujourdhui: IsoDate,
): Fait[] {
  const parId = personnesParId(personnes);
  const duProjet = affectations.filter((a) => a.projetId === projet.id);
  const phaseDe = (a: Affectation | undefined): string => a?.phaseId ?? CLE_SANS_PHASE;
  const planifies = duProjet
    .filter((a) => a.statut === 'confirmee' && parId.has(a.personneId))
    .map((a): Fait => {
      const personne = parId.get(a.personneId)!;
      return { personne, phaseCle: phaseDe(a), planifie: heuresAffectation(a, personne, ctx), realise: 0 };
    });
  const realises = saisies
    .filter((s) => s.projetId === projet.id && s.date <= aujourdhui && parId.has(s.personneId))
    .map((s): Fait => ({
      personne: parId.get(s.personneId)!,
      phaseCle: phaseDe(duProjet.find((a) => a.id === s.affectationId)),
      planifie: 0,
      realise: s.heures,
    }));
  return [...planifies, ...realises];
}

const somme = (valeurs: number[]): number => valeurs.reduce((t, v) => t + v, 0);
const montant = (f: Fait, heures: number): number => heures * (f.personne.tauxHoraire ?? 0);

function totaux(fs: Fait[]) {
  return {
    planifieHeures: somme(fs.map((f) => f.planifie)),
    planifieMontant: somme(fs.map((f) => montant(f, f.planifie))),
    realiseHeures: somme(fs.map((f) => f.realise)),
    realiseMontant: somme(fs.map((f) => montant(f, f.realise))),
    tauxManquant: fs.some((f) => f.personne.tauxHoraire === null),
  };
}

export function syntheseBudget(
  projet: Projet,
  personnes: Personne[],
  affectations: Affectation[],
  saisies: SaisieTemps[],
  ctx: ContexteCapacite,
  aujourdhui: IsoDate,
): SyntheseBudget {
  const t = totaux(faits(projet, personnes, affectations, saisies, ctx, aujourdhui));
  const budgetHeures = projet.typeBudget === 'heures' ? projet.budget : null;
  const budgetMontant = projet.typeBudget === 'montant' ? projet.budget : null;
  const resteHeures = budgetHeures === null ? null : budgetHeures - t.planifieHeures;
  const resteMontant = budgetMontant === null ? null : budgetMontant - t.planifieMontant;
  return {
    aucunBudget: projet.typeBudget === 'aucun',
    budgetHeures,
    budgetMontant,
    ...t,
    resteHeures,
    resteMontant,
    depasse: (resteHeures ?? 0) < 0 || (resteMontant ?? 0) < 0,
  };
}

function ligne(cle: string, libelle: string, budgetHeures: number | null, fs: Fait[]): LigneBudget {
  const t = totaux(fs);
  return { cle, libelle, budgetHeures, ...t, resteHeures: budgetHeures === null ? null : budgetHeures - t.planifieHeures };
}

export function detailParPhase(
  projet: Projet,
  phases: Phase[],
  personnes: Personne[],
  affectations: Affectation[],
  saisies: SaisieTemps[],
  ctx: ContexteCapacite,
  aujourdhui: IsoDate,
): LigneBudget[] {
  const fs = faits(projet, personnes, affectations, saisies, ctx, aujourdhui);
  const lignes = phases
    .filter((p) => p.projetId === projet.id)
    .map((p) => ligne(p.id, p.nom, p.budgetHeures, fs.filter((f) => f.phaseCle === p.id)));
  const connues = new Set(lignes.map((l) => l.cle));
  const orphelins = fs.filter((f) => !connues.has(f.phaseCle));
  return orphelins.length > 0 ? [...lignes, ligne(CLE_SANS_PHASE, 'Sans phase', null, orphelins)] : lignes;
}

export function detailParPersonne(
  projet: Projet,
  personnes: Personne[],
  affectations: Affectation[],
  saisies: SaisieTemps[],
  ctx: ContexteCapacite,
  aujourdhui: IsoDate,
): LigneBudget[] {
  const fs = faits(projet, personnes, affectations, saisies, ctx, aujourdhui);
  return personnes
    .filter((p) => fs.some((f) => f.personne.id === p.id))
    .map((p) => ligne(p.id, p.nom, null, fs.filter((f) => f.personne.id === p.id)));
}

/** Une entrée par semaine (lundi) du début à la fin du projet ; l'activité antérieure est cumulée dans la première semaine. */
export function seriesCumulees(
  projet: Projet,
  personnes: Personne[],
  affectations: Affectation[],
  saisies: SaisieTemps[],
  ctx: ContexteCapacite,
  aujourdhui: IsoDate,
): PointCumule[] {
  const semaines: IsoDate[] = [];
  for (let s = lundiDe(projet.dateDebut); s <= projet.dateFin; s = ajouterJours(s, 7)) semaines.push(s);
  if (semaines.length === 0) return [];
  const enMontant = projet.typeBudget === 'montant';
  const valeur = (personne: Personne, heures: number): number => (enMontant ? heures * (personne.tauxHoraire ?? 0) : heures);
  const indice = (date: IsoDate): number => {
    let i = 0;
    while (i + 1 < semaines.length && semaines[i + 1] <= date) i++;
    return i;
  };
  const fin = ajouterJours(semaines[semaines.length - 1], 6);
  const planifie = semaines.map(() => 0);
  const realise = semaines.map(() => 0);

  const confirmees = affectations.filter((a) => a.projetId === projet.id && a.statut === 'confirmee');
  const ctxProjet: ContexteCapacite = { ...ctx, affectations: confirmees };
  for (const personne of personnes) {
    const siennes = confirmees.filter((a) => a.personneId === personne.id);
    if (siennes.length === 0) continue;
    const debut = siennes.reduce((m, a) => (a.dateDebut < m ? a.dateDebut : m), semaines[0]);
    for (const jour of capacitePeriode(personne, debut, fin, ctxProjet).jours) {
      planifie[indice(jour.date)] += valeur(personne, jour.planifieConfirme);
    }
  }
  const parId = personnesParId(personnes);
  for (const s of saisies) {
    const personne = parId.get(s.personneId);
    if (s.projetId !== projet.id || s.date > aujourdhui || s.date > fin || !personne) continue;
    realise[indice(s.date)] += valeur(personne, s.heures);
  }
  let cumulPlanifie = 0;
  let cumulRealise = 0;
  return semaines.map((semaine, i) => {
    cumulPlanifie += planifie[i];
    cumulRealise += realise[i];
    return {
      semaine,
      budget: projet.typeBudget === 'aucun' ? 0 : projet.budget,
      planifieCumule: cumulPlanifie,
      realiseCumule: cumulRealise,
    };
  });
}
