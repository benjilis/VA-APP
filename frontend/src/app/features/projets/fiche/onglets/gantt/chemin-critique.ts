import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { Tache } from '../../../../../core/domain/projet.model';
import { ajouterJours, joursEntre, parseIso } from '../../../../../core/utils/dates';

export interface AnalyseChemin {
  finProjet: IsoDate | null;
  parTache: Record<Id, { finAuPlusTard: IsoDate; debutAuPlusTard: IsoDate; marge: number; critique: boolean }>;
  tachesIgnorees: Id[];
}

type Periode = Pick<Tache, 'dateDebut' | 'dateFin'>;

/** Jour de semaine ISO : 1 = lundi ... 7 = dimanche. */
function jourSemaine(d: IsoDate): number {
  return parseIso(d).getDay() || 7;
}

function estOuvre(d: IsoDate, joursOuvres: number[]): boolean {
  return joursOuvres.includes(jourSemaine(d));
}

function compterOuvres(debut: IsoDate, fin: IsoDate, joursOuvres: number[]): number {
  return joursEntre(debut, fin).filter((j) => estOuvre(j, joursOuvres)).length;
}

/** Nombre de jours ouvrés (fériés non pris en compte) de `dateDebut` à `dateFin` inclus. */
export function dureeOuvree(tache: Periode, joursOuvres: number[]): number {
  return compterOuvres(tache.dateDebut, tache.dateFin, joursOuvres);
}

/** Dernier jour ouvré strictement avant `d`. */
function ouvrePrecedent(d: IsoDate, joursOuvres: number[]): IsoDate {
  let jour = ajouterJours(d, -1);
  if (joursOuvres.length === 0) return jour;
  while (!estOuvre(jour, joursOuvres)) jour = ajouterJours(jour, -1);
  return jour;
}

/** Début au plus tard pour une fin donnée et une durée en jours ouvrés. */
function debutPour(fin: IsoDate, duree: number, joursOuvres: number[]): IsoDate {
  let debut = fin;
  for (let i = 1; i < duree; i++) debut = ouvrePrecedent(debut, joursOuvres);
  return debut;
}

/** Marge signée en jours ouvrés entre `dateFin` et `finAuPlusTard`. */
function marge(dateFin: IsoDate, finAuPlusTard: IsoDate, joursOuvres: number[]): number {
  if (finAuPlusTard >= dateFin) {
    return compterOuvres(ajouterJours(dateFin, 1), finAuPlusTard, joursOuvres);
  }
  return -compterOuvres(ajouterJours(finAuPlusTard, 1), dateFin, joursOuvres);
}

function predecesseursConnus(tache: Tache, parId: Map<Id, Tache>): Id[] {
  return tache.predecesseurIds.filter((p) => parId.has(p));
}

/** Une tâche est dans un cycle si elle est atteignable depuis elle-même en remontant les prédécesseurs. */
function tachesEnCycle(taches: Tache[], parId: Map<Id, Tache>): Set<Id> {
  const enCycle = new Set<Id>();
  for (const depart of taches) {
    const vus = new Set<Id>();
    const pile = predecesseursConnus(depart, parId);
    while (pile.length > 0) {
      const id = pile.pop()!;
      if (id === depart.id) {
        enCycle.add(depart.id);
        break;
      }
      if (vus.has(id)) continue;
      vus.add(id);
      pile.push(...predecesseursConnus(parId.get(id)!, parId));
    }
  }
  return enCycle;
}

/** Successeurs valides (hors tâches ignorées) de chaque tâche. */
function indexerSuccesseurs(taches: Tache[], parId: Map<Id, Tache>, ignorees: Set<Id>): Map<Id, Id[]> {
  const successeurs = new Map<Id, Id[]>();
  for (const t of taches) {
    if (ignorees.has(t.id)) continue;
    for (const p of predecesseursConnus(t, parId)) {
      if (ignorees.has(p)) continue;
      successeurs.set(p, [...(successeurs.get(p) ?? []), t.id]);
    }
  }
  return successeurs;
}

export function analyserChemin(taches: Tache[], joursOuvres: number[]): AnalyseChemin {
  if (taches.length === 0) return { finProjet: null, parTache: {}, tachesIgnorees: [] };

  const parId = new Map(taches.map((t) => [t.id, t]));
  const ignorees = tachesEnCycle(taches, parId);
  const successeurs = indexerSuccesseurs(taches, parId, ignorees);
  const finProjet = taches.reduce((max, t) => (t.dateFin > max ? t.dateFin : max), taches[0].dateFin);

  const parTache: AnalyseChemin['parTache'] = {};
  const calculer = (id: Id): AnalyseChemin['parTache'][Id] => {
    const deja = parTache[id];
    if (deja) return deja;
    const tache = parId.get(id)!;
    const debutsSuccesseurs = (successeurs.get(id) ?? []).map((s) => calculer(s).debutAuPlusTard);
    const finAuPlusTard =
      debutsSuccesseurs.length === 0
        ? finProjet
        : ouvrePrecedent(
            debutsSuccesseurs.reduce((min, d) => (d < min ? d : min)),
            joursOuvres,
          );
    const m = marge(tache.dateFin, finAuPlusTard, joursOuvres);
    return (parTache[id] = {
      finAuPlusTard,
      debutAuPlusTard: debutPour(finAuPlusTard, dureeOuvree(tache, joursOuvres), joursOuvres),
      marge: m,
      critique: m <= 0,
    });
  };

  for (const t of taches) {
    if (!ignorees.has(t.id)) calculer(t.id);
  }
  return { finProjet, parTache, tachesIgnorees: taches.filter((t) => ignorees.has(t.id)).map((t) => t.id) };
}
