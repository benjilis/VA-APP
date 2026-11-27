import { IsoDate } from '../../../../../core/domain/commun.model';
import { Jalon, Phase, Projet, Tache } from '../../../../../core/domain/projet.model';
import { ajouterJours, lundiDe, parseIso } from '../../../../../core/utils/dates';

const MS_PAR_JOUR = 86_400_000;

/** Nombre de jours entre deux dates ISO, insensible aux changements d'heure. */
export function joursDepuis(depart: IsoDate, date: IsoDate): number {
  const utc = (d: IsoDate): number => {
    const x = parseIso(d);
    return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  };
  return Math.round((utc(date) - utc(depart)) / MS_PAR_JOUR);
}

/** Échelle : dates du projet, élargies aux phases, tâches et jalons qui en sortent (F25-C5). */
export function echelle(projet: Projet, phases: Phase[], taches: Tache[], jalons: Jalon[]): { debut: IsoDate; fin: IsoDate } {
  const debuts = [projet.dateDebut, ...phases.map((p) => p.dateDebut), ...taches.map((t) => t.dateDebut), ...jalons.map((j) => j.date)];
  const fins = [projet.dateFin, ...phases.map((p) => p.dateFin), ...taches.map((t) => t.dateFin), ...jalons.map((j) => j.date)];
  return { debut: debuts.reduce((a, b) => (b < a ? b : a)), fin: fins.reduce((a, b) => (b > a ? b : a)) };
}

/** Position et largeur en px d'une barre, bornes incluses (F25-C3). */
export function positionBarre(debut: IsoDate, fin: IsoDate, debutEchelle: IsoDate, largeurJourPx: number): { gauche: number; largeur: number } {
  return { gauche: joursDepuis(debutEchelle, debut) * largeurJourPx, largeur: (joursDepuis(debut, fin) + 1) * largeurJourPx };
}

export interface SegmentEntete {
  libelle: string;
  gauche: number;
  largeur: number;
  /** Samedi ou dimanche (zoom Jour). */
  weekend: boolean;
}

type Unite = 'jour' | 'semaine' | 'mois' | 'annee';

const nomMois = new Intl.DateTimeFormat('fr-FR', { month: 'long' });
const moisCourt = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

function finDePeriode(d: IsoDate, unite: Unite): IsoDate {
  const x = parseIso(d);
  if (unite === 'jour') return d;
  if (unite === 'semaine') return ajouterJours(lundiDe(d), 6);
  const pad = (n: number): string => String(n).padStart(2, '0');
  if (unite === 'annee') return `${x.getFullYear()}-12-31`;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())}`;
}

function libelle(d: IsoDate, unite: Unite, haut: boolean): string {
  const x = parseIso(d);
  if (unite === 'annee') return String(x.getFullYear());
  if (unite === 'mois') return haut ? `${nomMois.format(x)} ${x.getFullYear()}` : moisCourt.format(x);
  if (unite === 'semaine') return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
  return String(x.getDate());
}

function segments(debut: IsoDate, fin: IsoDate, unite: Unite, haut: boolean, largeurJourPx: number): SegmentEntete[] {
  const resultat: SegmentEntete[] = [];
  for (let d = debut; d <= fin; ) {
    const bout = finDePeriode(d, unite);
    const fini = bout < fin ? bout : fin;
    const jourSemaine = parseIso(d).getDay();
    resultat.push({
      libelle: libelle(d, unite, haut),
      gauche: joursDepuis(debut, d) * largeurJourPx,
      largeur: (joursDepuis(d, fini) + 1) * largeurJourPx,
      weekend: unite === 'jour' && (jourSemaine === 0 || jourSemaine === 6),
    });
    d = ajouterJours(fini, 1);
  }
  return resultat;
}

/** En-tête de l'échelle : mois puis jours (Jour), mois puis semaines (Semaine), années puis mois (Mois). */
export function enteteEchelle(debut: IsoDate, fin: IsoDate, zoom: number, largeurJourPx: number): { haut: SegmentEntete[]; bas: SegmentEntete[] } {
  const unites: [Unite, Unite][] = [['mois', 'jour'], ['mois', 'semaine'], ['annee', 'mois']];
  const [uHaut, uBas] = unites[zoom] ?? unites[1];
  return { haut: segments(debut, fin, uHaut, true, largeurJourPx), bas: segments(debut, fin, uBas, false, largeurJourPx) };
}

const COUDE_PX = 7;
const POINTE_PX = 6;

/** Flèche fin → début à angles droits : tracé et pointe (le tracé s'arrête à la base de la pointe). */
export function trajetDependance(
  de: { droite: number; y: number }, vers: { gauche: number; y: number }, hauteurLigne: number,
): { trace: string; pointe: string } {
  const x1 = de.droite;
  const x2 = vers.gauche;
  const base = x2 - POINTE_PX;
  const pointe = `${x2},${vers.y} ${base},${vers.y - 3.5} ${base},${vers.y + 3.5}`;
  if (x2 - x1 >= COUDE_PX * 2) {
    const xm = x1 + COUDE_PX;
    return { trace: `M${x1},${de.y} H${xm} V${vers.y} H${base}`, pointe };
  }
  const entreLignes = de.y + (vers.y >= de.y ? 1 : -1) * (hauteurLigne / 2);
  const xe = x2 - COUDE_PX * 2;
  return { trace: `M${x1},${de.y} H${x1 + COUDE_PX} V${entreLignes} H${xe} V${vers.y} H${base}`, pointe };
}
