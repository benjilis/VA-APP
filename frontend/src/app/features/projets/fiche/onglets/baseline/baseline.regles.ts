import { ContexteCapacite, heuresAffectation, heuresPlanifieesProjet } from '../../../../../core/capacity';
import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation } from '../../../../../core/domain/planning.model';
import { Baseline, Phase, Projet, Tache } from '../../../../../core/domain/projet.model';
import { parseIso } from '../../../../../core/utils/dates';

/** Seuil d'alerte sur l'écart d'heures, en pourcentage de la baseline (H6). */
const SEUIL_ECART_POURCENT = 10;
const MS_PAR_JOUR = 86_400_000;

export type TypeLigne = 'projet' | 'phase' | 'tache';
export type EtatLigne = 'inchange' | 'ajoute' | 'supprime';

export interface LigneComparaison {
  type: TypeLigne;
  cibleId: Id;
  nom: string;
  etat: EtatLigne;
  heuresBaseline: number | null;
  heuresPlanifiees: number | null;
  ecartHeures: number | null;
  ecartPourcent: number | null;
  finBaseline: IsoDate | null;
  finActuelle: IsoDate | null;
  /** Retard positif, avance négative. */
  ecartJours: number | null;
  alerte: boolean;
}

function heuresConfirmees(
  affectations: Affectation[], personnes: Personne[], ctx: ContexteCapacite, selection: (a: Affectation) => boolean,
): number {
  return affectations
    .filter((a) => a.statut === 'confirmee' && selection(a))
    .reduce((somme, a) => {
      const personne = personnes.find((p) => p.id === a.personneId);
      return personne ? somme + heuresAffectation(a, personne, ctx) : somme;
    }, 0);
}

/** Contenu figé de la baseline : dates et heures planifiées du projet, de ses phases et de ses tâches (F16-C1). */
export function construireBaseline(
  projet: Projet, phases: Phase[], taches: Tache[], affectations: Affectation[], personnes: Personne[],
  ctx: ContexteCapacite, aujourdhui: IsoDate,
): Omit<Baseline, 'id'> {
  const duProjet = affectations.filter((a) => a.projetId === projet.id);
  const contexte: ContexteCapacite = { ...ctx, affectations: duProjet };
  return {
    projetId: projet.id,
    dateCreation: aujourdhui,
    projet: {
      dateDebut: projet.dateDebut, dateFin: projet.dateFin, heures: heuresPlanifieesProjet(projet.id, personnes, contexte),
    },
    phases: phases
      .filter((p) => p.projetId === projet.id)
      .map((p) => ({
        phaseId: p.id, nom: p.nom, dateDebut: p.dateDebut, dateFin: p.dateFin,
        heures: heuresConfirmees(duProjet, personnes, contexte, (a) => a.phaseId === p.id),
      })),
    taches: taches
      .filter((t) => t.projetId === projet.id)
      .map((t) => ({
        tacheId: t.id, nom: t.nom, dateDebut: t.dateDebut, dateFin: t.dateFin,
        heures: heuresConfirmees(duProjet, personnes, contexte, (a) => a.tacheId === t.id),
      })),
  };
}

interface Element { id: Id; nom: string; heures: number; dateFin: IsoDate }

function joursDEcart(de: IsoDate, a: IsoDate): number {
  return Math.round((parseIso(a).getTime() - parseIso(de).getTime()) / MS_PAR_JOUR);
}

function ligneDe(type: TypeLigne, base: Element | undefined, actuel: Element | undefined): LigneComparaison {
  const reference = (actuel ?? base)!;
  const commun = { type, cibleId: reference.id, nom: reference.nom };
  if (!base) {
    return {
      ...commun, etat: 'ajoute', heuresBaseline: null, heuresPlanifiees: actuel!.heures, ecartHeures: null,
      ecartPourcent: null, finBaseline: null, finActuelle: actuel!.dateFin, ecartJours: null, alerte: false,
    };
  }
  if (!actuel) {
    return {
      ...commun, etat: 'supprime', heuresBaseline: base.heures, heuresPlanifiees: null, ecartHeures: null,
      ecartPourcent: null, finBaseline: base.dateFin, finActuelle: null, ecartJours: null, alerte: false,
    };
  }
  const ecartHeures = actuel.heures - base.heures;
  const ecartJours = joursDEcart(base.dateFin, actuel.dateFin);
  // Comparaison sans division : exactement 10 % ne déclenche pas l'alerte ; baseline à 0 h, toute heure ajoutée alerte.
  const depassement = base.heures === 0
    ? ecartHeures !== 0
    : Math.abs(ecartHeures) * 100 > SEUIL_ECART_POURCENT * base.heures;
  return {
    ...commun, etat: 'inchange', heuresBaseline: base.heures, heuresPlanifiees: actuel.heures, ecartHeures,
    ecartPourcent: base.heures === 0 ? null : (ecartHeures / base.heures) * 100,
    finBaseline: base.dateFin, finActuelle: actuel.dateFin, ecartJours, alerte: depassement || ecartJours > 0,
  };
}

function apparier(type: TypeLigne, bases: Element[], actuels: Element[]): LigneComparaison[] {
  const lignes = actuels.map((a) => ligneDe(type, bases.find((b) => b.id === a.id), a));
  const supprimes = bases.filter((b) => !actuels.some((a) => a.id === b.id)).map((b) => ligneDe(type, b, undefined));
  return [...lignes, ...supprimes];
}

/** Compare la baseline figée à l'état actuel : projet, puis phases, puis tâches (F16-C2, F16-C3). */
export function comparer(baseline: Baseline, actuel: Omit<Baseline, 'id'>): LigneComparaison[] {
  const projet = (b: Omit<Baseline, 'id'>): Element => ({
    id: b.projetId, nom: 'Total du projet', heures: b.projet.heures, dateFin: b.projet.dateFin,
  });
  const phases = (b: Omit<Baseline, 'id'>): Element[] =>
    b.phases.map((p) => ({ id: p.phaseId, nom: p.nom, heures: p.heures, dateFin: p.dateFin }));
  const taches = (b: Omit<Baseline, 'id'>): Element[] =>
    b.taches.map((t) => ({ id: t.tacheId, nom: t.nom, heures: t.heures, dateFin: t.dateFin }));
  return [
    ligneDe('projet', projet(baseline), projet(actuel)),
    ...apparier('phase', phases(baseline), phases(actuel)),
    ...apparier('tache', taches(baseline), taches(actuel)),
  ];
}
