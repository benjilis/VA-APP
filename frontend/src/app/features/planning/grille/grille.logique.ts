import { IsoDate } from '../../../core/domain/commun.model';
import { ajouterJours, joursEntre, lundiDe, parseIso, versIso } from '../../../core/utils/dates';
import { VuePlanning } from '../planning.model';

/** Intervalle de dates inclusif (une affectation, un congé…). */
export interface IntervalleDates {
  dateDebut: IsoDate;
  dateFin: IsoDate;
}

export interface SegmentVisible {
  debutIndex: number;
  finIndex: number;
  tronqueAvant: boolean;
  tronqueApres: boolean;
}

/** Colonnes affichées : 7 jours (lundi au dimanche) ou tous les jours du mois de la date de référence. */
export function joursDeLaPeriode(vue: VuePlanning, reference: IsoDate): IsoDate[] {
  if (vue === 'semaine') {
    const lundi = lundiDe(reference);
    return joursEntre(lundi, ajouterJours(lundi, 6));
  }
  const date = parseIso(reference);
  const premier = versIso(new Date(date.getFullYear(), date.getMonth(), 1));
  const dernier = versIso(new Date(date.getFullYear(), date.getMonth() + 1, 0));
  return joursEntre(premier, dernier);
}

/** Précédent (-1) ou suivant (+1) : une semaine plus loin, ou le 1er du mois voisin. */
export function decalerReference(vue: VuePlanning, reference: IsoDate, sens: 1 | -1): IsoDate {
  if (vue === 'semaine') return ajouterJours(reference, 7 * sens);
  const date = parseIso(reference);
  return versIso(new Date(date.getFullYear(), date.getMonth() + sens, 1));
}

const formatJour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric' });
const formatMois = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

/** « 23 – 29 nov. 2026 », « 30 nov. – 6 déc. 2026 », « 28 déc. 2026 – 3 janv. 2027 ». */
export function libellePeriode(jours: IsoDate[]): string {
  if (jours.length === 0) return '';
  const debut = parseIso(jours[0]);
  const fin = parseIso(jours[jours.length - 1]);
  const partie = (d: Date, avecMois: boolean, avecAnnee: boolean): string =>
    [formatJour.format(d), avecMois ? formatMois.format(d) : '', avecAnnee ? String(d.getFullYear()) : '']
      .filter(Boolean)
      .join(' ');
  const memeAnnee = debut.getFullYear() === fin.getFullYear();
  const memeMois = memeAnnee && debut.getMonth() === fin.getMonth();
  if (memeMois) return `${partie(debut, false, false)} – ${partie(fin, true, true)}`;
  if (memeAnnee) return `${partie(debut, true, false)} – ${partie(fin, true, true)}`;
  return `${partie(debut, true, true)} – ${partie(fin, true, true)}`;
}

/** Part d'un intervalle qui tombe dans la période visible ; null s'il n'y en a aucune. */
export function segmentVisible(intervalle: IntervalleDates, jours: IsoDate[]): SegmentVisible | null {
  if (jours.length === 0) return null;
  const debutIndex = jours.findIndex((j) => j >= intervalle.dateDebut);
  let finIndex = jours.length - 1;
  while (finIndex >= 0 && jours[finIndex] > intervalle.dateFin) finIndex--;
  if (debutIndex === -1 || finIndex === -1 || debutIndex > finIndex) return null;
  return {
    debutIndex,
    finIndex,
    tronqueAvant: intervalle.dateDebut < jours[0],
    tronqueApres: intervalle.dateFin > jours[jours.length - 1],
  };
}

/**
 * Répartit les affectations visibles en pistes sans recouvrement (algorithme glouton par date de début puis id :
 * nombre de pistes minimal, résultat indépendant de l'ordre d'entrée).
 */
export function placerAffectations<T extends IntervalleDates & { id: string }>(affectations: T[], jours: IsoDate[]): T[][] {
  const visibles = affectations
    .filter((a) => segmentVisible(a, jours) !== null)
    .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut) || a.id.localeCompare(b.id));
  const pistes: T[][] = [];
  for (const a of visibles) {
    const piste = pistes.find((p) => p[p.length - 1].dateFin < a.dateDebut);
    if (piste) piste.push(a);
    else pistes.push([a]);
  }
  return pistes;
}

/** Heures au format français sans décimale inutile : 4 → « 4 », 1.5 → « 1,5 ». */
export function formaterHeures(heures: number): string {
  return String(Math.round(heures * 100) / 100).replace('.', ',');
}
