import { ContexteCapacite } from '../../core/capacity';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { Personne } from '../../core/domain/personne.model';
import { SaisieTemps } from '../../core/domain/planning.model';
import { ajouterJours, joursEntre, lundiDe, parseIso } from '../../core/utils/dates';

/** Pas de saisie des heures (F19-C2). */
export const PAS_SAISIE_HEURES = 0.25;
/** Plafond d'heures saisissables sur une journée (F19-C4). */
export const HEURES_JOURNEE_MAX = 24;

export interface JourSaisie {
  date: IsoDate;
  planifie: number;
  saisi: number | null;
}

/** Une ligne de la feuille de temps : une affectation, ou une ligne libre (`affectationId` null) sur un projet. */
export interface LigneSaisie {
  affectationId: Id | null;
  projetId: Id;
  jours: JourSaisie[];
}

const numeroJourIso = (date: IsoDate): number => ((parseIso(date).getDay() + 6) % 7) + 1;

function joursOuvresDeLaSemaine(lundi: IsoDate, ctx: ContexteCapacite): IsoDate[] {
  return joursEntre(lundi, ajouterJours(lundi, 6)).filter((d) => ctx.parametres.joursOuvres.includes(numeroJourIso(d)));
}

function saisiDuJour(saisies: SaisieTemps[], personneId: Id, affectationId: Id | null, projetId: Id, date: IsoDate): number | null {
  const s = saisies.find(
    (x) => x.personneId === personneId && x.date === date && x.affectationId === affectationId && (affectationId !== null || x.projetId === projetId),
  );
  return s ? s.heures : null;
}

/** Ligne libre d'un projet : aucun planifié, saisies sans affectation de la personne. */
export function ligneLibre(personne: Personne, projetId: Id, lundi: IsoDate, ctx: ContexteCapacite, saisies: SaisieTemps[]): LigneSaisie {
  return {
    affectationId: null,
    projetId,
    jours: joursOuvresDeLaSemaine(lundi, ctx).map((date) => ({
      date, planifie: 0, saisi: saisiDuJour(saisies, personne.id, null, projetId, date),
    })),
  };
}

/** Lignes de la semaine : une par affectation qui la chevauche, plus une ligne libre par projet saisi sans affectation. */
export function lignesDeLaSemaine(personne: Personne, lundi: IsoDate, ctx: ContexteCapacite, saisies: SaisieTemps[]): LigneSaisie[] {
  const dimanche = ajouterJours(lundi, 6);
  const jours = joursOuvresDeLaSemaine(lundi, ctx);
  const lignes: LigneSaisie[] = ctx.affectations
    .filter((a) => a.personneId === personne.id && a.dateDebut <= dimanche && a.dateFin >= lundi)
    .map((a) => ({
      affectationId: a.id,
      projetId: a.projetId,
      jours: jours.map((date) => ({
        date,
        planifie: date >= a.dateDebut && date <= a.dateFin ? a.heuresParJour : 0,
        saisi: saisiDuJour(saisies, personne.id, a.id, a.projetId, date),
      })),
    }));
  const projetsLibres = new Set<Id>();
  for (const s of saisies) {
    if (s.personneId === personne.id && s.affectationId === null && s.date >= lundi && s.date <= dimanche) projetsLibres.add(s.projetId);
  }
  for (const projetId of projetsLibres) lignes.push(ligneLibre(personne, projetId, lundi, ctx, saisies));
  return lignes;
}

/** Ajoute une ligne libre par projet demandé, sauf si une ligne libre existe déjà pour lui. */
export function avecLignesLibres(
  lignes: LigneSaisie[], projetIds: Id[], personne: Personne, lundi: IsoDate, ctx: ContexteCapacite, saisies: SaisieTemps[],
): LigneSaisie[] {
  const extra = projetIds
    .filter((id) => !lignes.some((l) => l.affectationId === null && l.projetId === id))
    .map((id) => ligneLibre(personne, id, lundi, ctx, saisies));
  return [...lignes, ...extra];
}

const somme = (valeurs: (number | null)[]): number => valeurs.reduce<number>((t, v) => t + (v ?? 0), 0);

/** Somme des heures saisies un jour (le planifié n'est jamais compté). */
export function totalJour(lignes: LigneSaisie[], date: IsoDate): number {
  return somme(lignes.flatMap((l) => l.jours.filter((j) => j.date === date).map((j) => j.saisi)));
}

export function totalSemaine(lignes: LigneSaisie[]): number {
  return somme(lignes.flatMap((l) => l.jours.map((j) => j.saisi)));
}

/** Nombre fini de 0 à 24, multiple de 0,25. */
export function heuresSaisieValides(h: number): boolean {
  return Number.isFinite(h) && h >= 0 && h <= HEURES_JOURNEE_MAX && Number.isInteger(h / PAS_SAISIE_HEURES);
}

/** Vrai si le total du jour, hors la ligne `indexLigne`, plus `heures` dépasse 24 h. */
export function depasseJournee(lignes: LigneSaisie[], date: IsoDate, indexLigne: number, heures: number): boolean {
  const autres = lignes.filter((_, i) => i !== indexLigne);
  return totalJour(autres, date) + heures > HEURES_JOURNEE_MAX;
}

/** Vrai si `lundi` est strictement après le lundi de la semaine de `aujourdhui`. */
export function semaineAnticipee(lundi: IsoDate, aujourdhui: IsoDate): boolean {
  return lundi > lundiDe(aujourdhui);
}
