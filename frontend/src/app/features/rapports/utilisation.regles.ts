import { CapacitePeriode, ContexteCapacite, StatutCharge, capacitePeriode } from '../../core/capacity';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { Personne } from '../../core/domain/personne.model';
import { Equipe, Profil } from '../../core/domain/referentiel.model';
import { ajouterJours, lundiDe, parseIso, versIso } from '../../core/utils/dates';

export type ChoixPeriode = 'semaine' | 'mois' | 'trois_mois';

/** Période d'un choix prédéfini ; « Les 3 prochains mois » = aujourd'hui à + 3 mois - 1 jour. */
export function periodePredefinie(choix: ChoixPeriode, aujourdhui: IsoDate): { debut: IsoDate; fin: IsoDate } {
  const date = parseIso(aujourdhui);
  if (choix === 'semaine') {
    const lundi = lundiDe(aujourdhui);
    return { debut: lundi, fin: ajouterJours(lundi, 6) };
  }
  if (choix === 'mois') {
    const annee = date.getFullYear();
    const mois = date.getMonth();
    return { debut: versIso(new Date(annee, mois, 1)), fin: versIso(new Date(annee, mois + 1, 0)) };
  }
  const cible = date.getMonth() + 3;
  const dernierJour = new Date(date.getFullYear(), cible + 1, 0).getDate();
  const dansTroisMois = new Date(date.getFullYear(), cible, Math.min(date.getDate(), dernierJour));
  return { debut: aujourdhui, fin: ajouterJours(versIso(dansTroisMois), -1) };
}

export interface Indicateurs {
  capaciteBrute: number;
  capaciteNette: number;
  planifieConfirme: number;
  planifieProvisoire: number;
  tauxUtilisation: number | null;
  heuresConge: number;
}

const somme = (periodes: CapacitePeriode[], champ: (p: CapacitePeriode) => number): number =>
  periodes.reduce((total, p) => total + champ(p), 0);

/** Totaux d'un ensemble de périodes ; taux = Σ confirmé / Σ brute, arrondi, null si Σ brute = 0. */
export function indicateursGlobaux(periodes: CapacitePeriode[]): Indicateurs {
  const capaciteBrute = somme(periodes, (p) => p.capaciteBrute);
  const planifieConfirme = somme(periodes, (p) => p.planifieConfirme);
  return {
    capaciteBrute,
    capaciteNette: somme(periodes, (p) => p.capaciteNette),
    planifieConfirme,
    planifieProvisoire: somme(periodes, (p) => p.planifieProvisoire),
    tauxUtilisation: capaciteBrute > 0 ? Math.round((planifieConfirme / capaciteBrute) * 100) : null,
    heuresConge: somme(periodes, (p) => p.heuresConge),
  };
}

export interface LignePersonne {
  personne: Personne;
  periode: CapacitePeriode;
}

/** Une ligne par personne active, dans l'ordre d'entrée. */
export function lignesParPersonne(personnes: Personne[], debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite): LignePersonne[] {
  return personnes.filter((p) => !p.archive).map((personne) => ({ personne, periode: capacitePeriode(personne, debut, fin, ctx) }));
}

export type Colonne =
  | 'nom' | 'capaciteBrute' | 'capaciteNette' | 'planifieConfirme' | 'planifieProvisoire' | 'tauxUtilisation' | 'heuresConge' | 'statut';

export const LIBELLE_STATUT: Record<StatutCharge, string> = {
  surallocation: 'Surallocation',
  sous_utilisation: 'Sous-utilisation',
  normal: 'Normal',
};

function comparer(a: LignePersonne, b: LignePersonne, colonne: Colonne): number {
  switch (colonne) {
    case 'nom':
      return a.personne.nom.localeCompare(b.personne.nom, 'fr');
    case 'statut':
      return LIBELLE_STATUT[a.periode.statut].localeCompare(LIBELLE_STATUT[b.periode.statut], 'fr');
    case 'tauxUtilisation':
      return (a.periode.tauxUtilisation ?? 0) - (b.periode.tauxUtilisation ?? 0);
    default:
      return a.periode[colonne] - b.periode[colonne];
  }
}

/** Nouveau tableau trié ; un taux null est toujours en dernier. */
export function trier(lignes: LignePersonne[], colonne: Colonne, sens: 'asc' | 'desc'): LignePersonne[] {
  const facteur = sens === 'asc' ? 1 : -1;
  return [...lignes].sort((a, b) => {
    if (colonne === 'tauxUtilisation') {
      const nulA = a.periode.tauxUtilisation === null;
      const nulB = b.periode.tauxUtilisation === null;
      if (nulA || nulB) return Number(nulA) - Number(nulB);
    }
    return facteur * comparer(a, b, colonne);
  });
}

export interface GroupeUtilisation {
  cle: string;
  libelle: string;
  lignes: LignePersonne[];
  sousTotaux: Indicateurs;
}

function groupe(cle: string, libelle: string, lignes: LignePersonne[]): GroupeUtilisation {
  return { cle, libelle, lignes, sousTotaux: indicateursGlobaux(lignes.map((l) => l.periode)) };
}

/** Regroupe les lignes (ordre conservé dans chaque groupe) ; groupes triés par libellé. */
export function regrouper(
  lignes: LignePersonne[], par: 'aucun' | 'equipe' | 'profil', ref: { equipes: Equipe[]; profils: Profil[] },
): GroupeUtilisation[] {
  if (par === 'aucun') return [groupe('aucun', 'Toutes les personnes', lignes)];
  const parCle = new Map<string, { libelle: string; lignes: LignePersonne[] }>();
  for (const l of lignes) {
    const id: Id | null = par === 'equipe' ? l.personne.equipeId : l.personne.profilId;
    const nom = par === 'equipe' ? ref.equipes.find((e) => e.id === id)?.nom : ref.profils.find((p) => p.id === id)?.nom;
    const libelle = nom ?? (par === 'equipe' ? 'Sans équipe' : 'Sans profil');
    const existant = parCle.get(libelle) ?? { libelle, lignes: [] };
    existant.lignes.push(l);
    parCle.set(libelle, existant);
  }
  return [...parCle.values()]
    .sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'))
    .map((g) => groupe(g.libelle, g.libelle, g.lignes));
}

export interface SerieSemaine {
  semaine: IsoDate;
  capaciteNette: number;
  planifie: number;
}

/** Une entrée par semaine touchée par la période, calculée sur semaine ∩ période (personnes actives, planifié confirmé). */
export function seriesParSemaine(personnes: Personne[], debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite): SerieSemaine[] {
  const actives = personnes.filter((p) => !p.archive);
  const series: SerieSemaine[] = [];
  for (let lundi = lundiDe(debut); lundi <= fin; lundi = ajouterJours(lundi, 7)) {
    const du = lundi > debut ? lundi : debut;
    const dimanche = ajouterJours(lundi, 6);
    const au = dimanche < fin ? dimanche : fin;
    const periodes = actives.map((p) => capacitePeriode(p, du, au, ctx));
    series.push({
      semaine: lundi,
      capaciteNette: periodes.reduce((t, p) => t + p.capaciteNette, 0),
      planifie: periodes.reduce((t, p) => t + p.planifieConfirme, 0),
    });
  }
  return series;
}
