import { IsoDate } from '../domain/commun.model';

const deuxChiffres = (n: number): string => String(n).padStart(2, '0');

/** Date ISO vers Date locale à minuit. */
export function parseIso(d: IsoDate): Date {
  const [annee, mois, jour] = d.split('-').map(Number);
  return new Date(annee, mois - 1, jour);
}

/** Date locale vers 'AAAA-MM-JJ' (heure locale, pas UTC). */
export function versIso(d: Date): IsoDate {
  return `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
}

export function ajouterJours(d: IsoDate, n: number): IsoDate {
  const date = parseIso(d);
  date.setDate(date.getDate() + n);
  return versIso(date);
}

/** Tous les jours de `debut` à `fin` inclus ; liste vide si `debut` > `fin`. */
export function joursEntre(debut: IsoDate, fin: IsoDate): IsoDate[] {
  const jours: IsoDate[] = [];
  for (let jour = debut; jour <= fin; jour = ajouterJours(jour, 1)) jours.push(jour);
  return jours;
}

/** Lundi de la semaine contenant `d` (la semaine commence le lundi). */
export function lundiDe(d: IsoDate): IsoDate {
  const decalage = (parseIso(d).getDay() + 6) % 7;
  return ajouterJours(d, -decalage);
}

/** 'JJ/MM/AAAA' */
export function formatFr(d: IsoDate): string {
  const [annee, mois, jour] = d.split('-');
  return `${jour}/${mois}/${annee}`;
}
