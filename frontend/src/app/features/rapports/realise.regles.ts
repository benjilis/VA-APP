import { ContexteCapacite, heuresAffectation } from '../../core/capacity';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { ECART_REALISE_ALERTE_PCT } from '../../core/domain/constantes';
import { Personne } from '../../core/domain/personne.model';
import { Affectation, SaisieTemps } from '../../core/domain/planning.model';
import { Projet } from '../../core/domain/projet.model';
import { ajouterJours, lundiDe } from '../../core/utils/dates';

/** Ligne du tableau « planifié vs réalisé » (F28-C3, C4). `id` est null pour « Hors projet planifié ». */
export interface LigneRealise {
  id: Id | null;
  nom: string;
  planifie: number;
  realise: number;
  ecartHeures: number;
  ecartPct: number | null;
  alerte: boolean;
}

export interface IndicateursRealise {
  planifie: number;
  realise: number;
  ecart: number;
  tauxRealisation: number | null;
  facturable: number;
  nonFacturable: number;
  partFacturable: number | null;
}

export interface SerieRealiseSemaine {
  semaine: IsoDate;
  planifie: number;
  realise: number;
  realiseFacturable: number;
}

export const LIBELLE_HORS_PROJET = 'Hors projet planifié';

const somme = (valeurs: number[]): number => valeurs.reduce((total, v) => total + v, 0);

/** Écart, écart % (null si planifié = 0) et alerte (strictement au-dessus du seuil) d'un couple planifié / réalisé. */
export function mesurerEcart(planifie: number, realise: number): Pick<LigneRealise, 'ecartHeures' | 'ecartPct' | 'alerte'> {
  const ecartHeures = realise - planifie;
  return {
    ecartHeures,
    ecartPct: planifie > 0 ? (ecartHeures / planifie) * 100 : null,
    alerte: planifie > 0 && Math.abs(ecartHeures) * 100 > ECART_REALISE_ALERTE_PCT * planifie,
  };
}

const ligne = (id: Id | null, nom: string, planifie: number, realise: number): LigneRealise => ({
  id, nom, planifie, realise, ...mesurerEcart(planifie, realise),
});

/** Heures planifiées (affectations confirmées, jours travaillés F08) d'une affectation sur [debut, fin]. */
function planifieSur(a: Affectation, personne: Personne, debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite): number {
  const dateDebut = a.dateDebut > debut ? a.dateDebut : debut;
  const dateFin = a.dateFin < fin ? a.dateFin : fin;
  return dateDebut > dateFin ? 0 : heuresAffectation({ ...a, dateDebut, dateFin }, personne, ctx);
}

interface Planifie {
  affectation: Affectation;
  heures: number;
}

/** Affectations confirmées des personnes fournies, avec leurs heures sur la période (> 0 seulement). */
function planifies(personnes: Personne[], affectations: Affectation[], debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite): Planifie[] {
  const parId = new Map(personnes.map((p) => [p.id, p]));
  const resultat: Planifie[] = [];
  for (const affectation of affectations) {
    const personne = parId.get(affectation.personneId);
    if (!personne || affectation.statut !== 'confirmee') continue;
    const heures = planifieSur(affectation, personne, debut, fin, ctx);
    if (heures > 0) resultat.push({ affectation, heures });
  }
  return resultat;
}

/** Saisies des personnes fournies dont la date est dans la période. */
function saisiesDe(personnes: Personne[], saisies: SaisieTemps[], debut: IsoDate, fin: IsoDate): SaisieTemps[] {
  const ids = new Set(personnes.map((p) => p.id));
  return saisies.filter((s) => ids.has(s.personneId) && s.date >= debut && s.date <= fin);
}

/** Une ligne par projet planifié sur la période, puis « Hors projet planifié » (id null) s'il y a des saisies sur d'autres projets. */
export function lignesParProjet(
  projets: Projet[], personnes: Personne[], affectations: Affectation[], saisies: SaisieTemps[],
  debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite,
): LigneRealise[] {
  const planifieParProjet = new Map<Id, number>();
  for (const { affectation, heures } of planifies(personnes, affectations, debut, fin, ctx)) {
    planifieParProjet.set(affectation.projetId, (planifieParProjet.get(affectation.projetId) ?? 0) + heures);
  }
  const realiseParProjet = new Map<Id, number>();
  let horsProjet = 0;
  for (const s of saisiesDe(personnes, saisies, debut, fin)) {
    if (planifieParProjet.has(s.projetId)) realiseParProjet.set(s.projetId, (realiseParProjet.get(s.projetId) ?? 0) + s.heures);
    else horsProjet += s.heures;
  }
  const lignes = projets
    .filter((p) => planifieParProjet.has(p.id))
    .map((p) => ligne(p.id, p.nom, planifieParProjet.get(p.id) ?? 0, realiseParProjet.get(p.id) ?? 0))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  if (horsProjet > 0) lignes.push(ligne(null, LIBELLE_HORS_PROJET, 0, horsProjet));
  return lignes;
}

/** Une ligne par personne fournie, dans l'ordre d'entrée. */
export function lignesParPersonne(
  personnes: Personne[], affectations: Affectation[], saisies: SaisieTemps[], debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite,
): LigneRealise[] {
  const plan = planifies(personnes, affectations, debut, fin, ctx);
  const faites = saisiesDe(personnes, saisies, debut, fin);
  return personnes.map((p) =>
    ligne(
      p.id, p.nom,
      somme(plan.filter((x) => x.affectation.personneId === p.id).map((x) => x.heures)),
      somme(faites.filter((s) => s.personneId === p.id).map((s) => s.heures)),
    ),
  );
}

function totaux(projets: Projet[], personnes: Personne[], affectations: Affectation[], saisies: SaisieTemps[], debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite) {
  const facturables = new Set(projets.filter((p) => p.facturable).map((p) => p.id));
  const faites = saisiesDe(personnes, saisies, debut, fin);
  return {
    planifie: somme(planifies(personnes, affectations, debut, fin, ctx).map((x) => x.heures)),
    realise: somme(faites.map((s) => s.heures)),
    realiseFacturable: somme(faites.filter((s) => facturables.has(s.projetId)).map((s) => s.heures)),
  };
}

export function indicateursRealise(
  projets: Projet[], personnes: Personne[], affectations: Affectation[], saisies: SaisieTemps[],
  debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite,
): IndicateursRealise {
  const t = totaux(projets, personnes, affectations, saisies, debut, fin, ctx);
  return {
    planifie: t.planifie,
    realise: t.realise,
    ecart: t.realise - t.planifie,
    tauxRealisation: t.planifie > 0 ? (t.realise / t.planifie) * 100 : null,
    facturable: t.realiseFacturable,
    nonFacturable: t.realise - t.realiseFacturable,
    partFacturable: t.realise > 0 ? (t.realiseFacturable / t.realise) * 100 : null,
  };
}

/** Une entrée par semaine (lundi) touchée par la période ; seuls les jours de la période comptent. */
export function seriesRealiseParSemaine(
  projets: Projet[], personnes: Personne[], affectations: Affectation[], saisies: SaisieTemps[],
  debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite,
): SerieRealiseSemaine[] {
  const series: SerieRealiseSemaine[] = [];
  for (let lundi = lundiDe(debut); lundi <= fin; lundi = ajouterJours(lundi, 7)) {
    const dimanche = ajouterJours(lundi, 6);
    const du = lundi > debut ? lundi : debut;
    const au = dimanche < fin ? dimanche : fin;
    series.push({ semaine: lundi, ...totaux(projets, personnes, affectations, saisies, du, au, ctx) });
  }
  return series;
}
