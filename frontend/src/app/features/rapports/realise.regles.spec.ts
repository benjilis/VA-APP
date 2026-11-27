import { ContexteCapacite } from '../../core/capacity';
import { ECART_REALISE_ALERTE_PCT } from '../../core/domain/constantes';
import { Personne } from '../../core/domain/personne.model';
import { Affectation, SaisieTemps } from '../../core/domain/planning.model';
import { Projet } from '../../core/domain/projet.model';
import { indicateursRealise, lignesParPersonne, lignesParProjet, seriesRealiseParSemaine } from './realise.regles';

/*
 * API imposée — features/rapports/realise.regles.ts (fonctions pures, sans Angular) :
 *
 *   interface LigneRealise { id: Id | null; nom: string; planifie: number; realise: number;
 *                            ecartHeures: number; ecartPct: number | null; alerte: boolean; }
 *     - id = id du projet (lignesParProjet) ou de la personne (lignesParPersonne) ; null pour la ligne « Hors projet planifié ».
 *     - ecartHeures = realise − planifie ; ecartPct = ecartHeures / planifie × 100 (non arrondi ou arrondi, tolérance 0,5), null si planifie = 0.
 *     - alerte = ecartPct !== null && |ecartPct| > ECART_REALISE_ALERTE_PCT (strictement).
 *   lignesParProjet(projets, personnes, affectations, saisies, debut, fin, ctx): LigneRealise[]
 *     - une ligne par projet ayant du planifié > 0 sur la période (réalisé éventuellement 0) ;
 *     - les saisies sur des projets sans planifié sur la période sont regroupées dans UNE ligne finale { id: null, nom: 'Hors projet planifié',
 *       planifie: 0, realise, ecartHeures: realise, ecartPct: null, alerte: false }, présente seulement si ce réalisé est > 0.
 *   lignesParPersonne(personnes, affectations, saisies, debut, fin, ctx): LigneRealise[]   (une ligne par personne fournie, id = personneId)
 *   indicateursRealise(projets, personnes, affectations, saisies, debut, fin, ctx): IndicateursRealise =
 *     { planifie, realise, ecart, tauxRealisation: number | null, facturable, nonFacturable, partFacturable: number | null }
 *   seriesRealiseParSemaine(projets, personnes, affectations, saisies, debut, fin, ctx): { semaine: IsoDate (lundi); planifie; realise; realiseFacturable }[]
 *     triées par semaine ; une entrée par semaine touchée par la période ; seuls les jours de la période comptent.
 * Constante : core/domain/constantes.ts exporte ECART_REALISE_ALERTE_PCT = 10.
 */

const PARAMETRES = { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 };
const perso = (id: string, nom: string): Personne => ({
  id, nom, email: `${id}@x.test`, profilId: 'pf', competenceIds: [], equipeId: null, lieuId: null,
  heuresParJour: 8, tauxHoraire: null, type: 'salarie', archive: false,
});
const projet = (id: string, nom: string, facturable: boolean): Projet => ({
  id, nom, client: 'C', couleur: '#000000', chefDeProjetId: null, statut: 'confirme', dateDebut: '2026-01-01', dateFin: '2026-12-31',
  typeBudget: 'aucun', budget: 0, facturable, description: '',
});
let n = 0;
const aff = (personneId: string, projetId: string, debut: string, fin: string, h: number, statut: 'confirmee' | 'provisoire' = 'confirmee'): Affectation => ({
  id: `a${++n}`, personneId, projetId, phaseId: null, tacheId: null, libelle: null, dateDebut: debut, dateFin: fin, heuresParJour: h, statut, note: '',
});
const saisie = (personneId: string, projetId: string, date: string, heures: number): SaisieTemps => ({
  id: `s${++n}`, personneId, projetId, affectationId: null, date, heures,
});

const alice = perso('alice', 'Alice');
const bob = perso('bob', 'Bob');
const camille = perso('camille', 'Camille');
const personnes = [alice, bob, camille];
const alpha = projet('alpha', 'Alpha', true);
const beta = projet('beta', 'Beta', false);
const gamma = projet('gamma', 'Gamma', true);
const delta = projet('delta', 'Delta', true);
const projets = [alpha, beta, gamma, delta];

const affectations: Affectation[] = [
  aff('alice', 'alpha', '2026-11-23', '2026-11-27', 4), // 5 j × 4 = 20
  aff('bob', 'alpha', '2026-11-23', '2026-11-25', 8), // 3 j × 8 = 24
  aff('bob', 'beta', '2026-11-23', '2026-11-24', 4), // 2 j × 4 = 8
  aff('camille', 'alpha', '2026-11-26', '2026-11-29', 5), // jeudi, vendredi seulement = 10 (week-end non travaillé)
  aff('alice', 'beta', '2026-11-23', '2026-11-27', 2, 'provisoire'), // ignoré
  aff('bob', 'delta', '2026-11-23', '2026-11-27', 2, 'provisoire'), // ignoré : delta reste sans planifié
];
const saisies: SaisieTemps[] = [
  saisie('alice', 'alpha', '2026-11-23', 8), saisie('alice', 'alpha', '2026-11-24', 8), // 16
  saisie('alice', 'gamma', '2026-11-25', 3), // hors projet planifié
  saisie('alice', 'alpha', '2026-12-01', 8), // hors période semaine 1
  saisie('bob', 'alpha', '2026-11-23', 8), saisie('bob', 'alpha', '2026-11-24', 8), saisie('bob', 'alpha', '2026-11-25', 8), // 24
  saisie('bob', 'beta', '2026-11-23', 6), saisie('bob', 'beta', '2026-11-24', 6), // 12
  saisie('bob', 'delta', '2026-11-26', 2), // hors projet planifié (affectation provisoire seulement)
  saisie('camille', 'alpha', '2026-11-26', 5), saisie('camille', 'alpha', '2026-11-27', 5), // 10
];
const ctx: ContexteCapacite = { parametres: PARAMETRES, joursFeries: [], conges: [], affectations };
const SEMAINE = ['2026-11-23', '2026-11-29'] as const;

const ligne = <T extends { id: string | null }>(ls: T[], id: string | null): T => ls.find((l) => l.id === id)!;

describe('constante ECART_REALISE_ALERTE_PCT', () => {
  it('F28-C3 vaut 10 (%)', () => {
    expect(ECART_REALISE_ALERTE_PCT).toBe(10);
  });
});

describe('realise.regles — lignesParProjet', () => {
  const lignes = () => lignesParProjet(projets, personnes, affectations, saisies, ...SEMAINE, ctx);

  it('F28-C2 planifié = affectations confirmées sur jours travaillés, réalisé = somme des saisies, écart en h', () => {
    const l = lignes();
    expect(ligne(l, 'alpha').planifie).toBeCloseTo(54, 5); // 20 + 24 + 10 (provisoires et week-end exclus)
    expect(ligne(l, 'alpha').realise).toBeCloseTo(50, 5); // 16 + 24 + 10, la saisie du 01/12 est hors période
    expect(ligne(l, 'alpha').ecartHeures).toBeCloseTo(-4, 5);
    expect(ligne(l, 'beta').planifie).toBeCloseTo(8, 5);
    expect(ligne(l, 'beta').realise).toBeCloseTo(12, 5);
    expect(ligne(l, 'beta').ecartHeures).toBeCloseTo(4, 5);
  });

  it('F28-C2 écart en % du planifié', () => {
    expect(ligne(lignes(), 'alpha').ecartPct!).toBeCloseTo(-7.4, 0);
    expect(ligne(lignes(), 'beta').ecartPct!).toBeCloseTo(50, 0);
  });

  it('F28-C2 une période plus courte tronque planifié et réalisé aux jours de la période', () => {
    const l = lignesParProjet(projets, personnes, affectations, saisies, '2026-11-23', '2026-11-25', ctx);
    expect(ligne(l, 'alpha').planifie).toBeCloseTo(12 + 24, 5); // alice 3 j × 4 + bob 3 j × 8, camille hors période
    expect(ligne(l, 'alpha').realise).toBeCloseTo(16 + 24, 5);
  });

  it('F28-C2 écart % absent (null) quand le planifié vaut 0', () => {
    const l = lignesParProjet(projets, personnes, affectations, saisies, ...SEMAINE, ctx);
    expect(ligne(l, null).planifie).toBe(0);
    expect(ligne(l, null).ecartPct).toBeNull();
  });

  it('F28-C3 les saisies sur des projets sans planifié sont regroupées dans « Hors projet planifié », en dernier', () => {
    const l = lignes();
    const hors = l[l.length - 1];
    expect(hors.id).toBeNull();
    expect(hors.nom).toBe('Hors projet planifié');
    expect(hors.realise).toBeCloseTo(5, 5); // gamma 3 + delta 2 (affectation provisoire non comptée)
    expect(hors.ecartHeures).toBeCloseTo(5, 5);
    expect(hors.alerte).toBe(false);
    expect(l.map((x) => x.id)).not.toContain('gamma');
    expect(l.map((x) => x.id)).not.toContain('delta');
  });

  it('F28-C3 pas de ligne « Hors projet planifié » sans saisie hors planifié', () => {
    const sansHors = saisies.filter((s) => s.projetId !== 'gamma' && s.projetId !== 'delta');
    expect(lignesParProjet(projets, personnes, affectations, sansHors, ...SEMAINE, ctx).some((l) => l.id === null)).toBe(false);
  });

  it('F28-C3 un projet planifié sans saisie apparaît avec réalisé 0 et écart −100 %', () => {
    const l = lignesParProjet(projets, personnes, affectations, [], ...SEMAINE, ctx);
    expect(ligne(l, 'alpha').realise).toBe(0);
    expect(ligne(l, 'alpha').ecartPct!).toBeCloseTo(-100, 5);
    expect(ligne(l, 'alpha').alerte).toBe(true);
  });

  it('F28-C3 un projet sans planifié ni réalisé sur la période n\'a pas de ligne', () => {
    const l = lignesParProjet(projets, personnes, affectations, saisies, '2026-11-02', '2026-11-06', ctx);
    expect(l).toEqual([]);
  });

  it('F28-C3 alerte si |écart %| > seuil : −7,4 % non, +50 % oui', () => {
    const l = lignes();
    expect(ligne(l, 'alpha').alerte).toBe(false);
    expect(ligne(l, 'beta').alerte).toBe(true);
  });

  it('F28-C3 alerte stricte : exactement 10 % n\'alerte pas, 11 % et −11 % alertent', () => {
    const a = (h: number, r: number) => {
      const p = [aff('alice', 'alpha', '2026-11-23', '2026-11-24', h / 2)];
      const s = [saisie('alice', 'alpha', '2026-11-23', r)];
      return lignesParProjet([alpha], [alice], p, s, ...SEMAINE, { ...ctx, affectations: p })[0];
    };
    expect(a(10, 11).ecartPct!).toBeCloseTo(10, 5);
    expect(a(10, 11).alerte).toBe(false);
    expect(a(10, 9).alerte).toBe(false);
    expect(a(10, 11.1).alerte).toBe(true);
    expect(a(10, 8.9).alerte).toBe(true);
  });
});

describe('realise.regles — lignesParPersonne', () => {
  const lignes = () => lignesParPersonne(personnes, affectations, saisies, ...SEMAINE, ctx);

  it('F28-C4 une ligne par personne avec planifié, réalisé, écart h et %', () => {
    const l = lignes();
    expect(l.map((x) => x.id)).toEqual(['alice', 'bob', 'camille']);
    expect(ligne(l, 'alice')).toMatchObject({ nom: 'Alice', planifie: 20, realise: 19, ecartHeures: -1 });
    expect(ligne(l, 'alice').ecartPct!).toBeCloseTo(-5, 0);
    expect(ligne(l, 'bob')).toMatchObject({ nom: 'Bob', planifie: 32, realise: 38, ecartHeures: 6 });
    expect(ligne(l, 'bob').ecartPct!).toBeCloseTo(18.75, 0);
    expect(ligne(l, 'camille')).toMatchObject({ planifie: 10, realise: 10, ecartHeures: 0 });
  });

  it('F28-C4 alertes par personne selon le seuil', () => {
    const l = lignes();
    expect(ligne(l, 'alice').alerte).toBe(false);
    expect(ligne(l, 'bob').alerte).toBe(true);
    expect(ligne(l, 'camille').alerte).toBe(false);
  });

  it('F28-C4 personne sans planifié : écart % null et pas d\'alerte', () => {
    const l = lignesParPersonne([alice], [], [saisie('alice', 'alpha', '2026-11-23', 4)], ...SEMAINE, { ...ctx, affectations: [] });
    expect(l[0]).toMatchObject({ planifie: 0, realise: 4, ecartHeures: 4, ecartPct: null, alerte: false });
  });

  it('F28-C6 ne renvoie que les personnes fournies (le membre ne passe que sa fiche)', () => {
    const l = lignesParPersonne([bob], affectations, saisies, ...SEMAINE, ctx);
    expect(l.map((x) => x.id)).toEqual(['bob']);
  });
});

describe('realise.regles — indicateursRealise', () => {
  it('F28-C5 planifié, réalisé, écart, taux de réalisation, facturable, non facturable, part facturable', () => {
    const i = indicateursRealise(projets, personnes, affectations, saisies, ...SEMAINE, ctx);
    expect(i.planifie).toBeCloseTo(62, 5);
    expect(i.realise).toBeCloseTo(67, 5);
    expect(i.ecart).toBeCloseTo(5, 5);
    expect(i.tauxRealisation!).toBeCloseTo(108.06, 0);
    expect(i.facturable).toBeCloseTo(55, 5); // alpha 50 + gamma 3 + delta 2
    expect(i.nonFacturable).toBeCloseTo(12, 5); // beta
    expect(i.partFacturable!).toBeCloseTo(82.09, 0);
  });

  it('F28-C5 sans planifié le taux de réalisation est null ; sans réalisé la part facturable est null', () => {
    const i = indicateursRealise(projets, personnes, [], [saisie('bob', 'beta', '2026-11-23', 4)], ...SEMAINE, { ...ctx, affectations: [] });
    expect(i.planifie).toBe(0);
    expect(i.tauxRealisation).toBeNull();
    expect(i.partFacturable!).toBeCloseTo(0, 5);
    const vide = indicateursRealise(projets, personnes, affectations, [], ...SEMAINE, ctx);
    expect(vide.realise).toBe(0);
    expect(vide.partFacturable).toBeNull();
    expect(vide.tauxRealisation!).toBeCloseTo(0, 5);
    expect(vide.ecart).toBeCloseTo(-62, 5);
  });
});

describe('realise.regles — seriesRealiseParSemaine', () => {
  it('F28-C7 une entrée par semaine (lundi) avec planifié, réalisé et réalisé facturable', () => {
    const s = seriesRealiseParSemaine(projets, personnes, affectations, saisies, '2026-11-23', '2026-12-06', ctx);
    expect(s.map((x) => x.semaine)).toEqual(['2026-11-23', '2026-11-30']);
    expect(s[0].planifie).toBeCloseTo(62, 5);
    expect(s[0].realise).toBeCloseTo(67, 5);
    expect(s[0].realiseFacturable).toBeCloseTo(55, 5);
    expect(s[1]).toMatchObject({ planifie: 0, realise: 8, realiseFacturable: 8 });
  });

  it('F28-C7 période commençant en milieu de semaine : seuls les jours de la période comptent', () => {
    const s = seriesRealiseParSemaine(projets, personnes, affectations, saisies, '2026-11-25', '2026-12-02', ctx);
    expect(s.map((x) => x.semaine)).toEqual(['2026-11-23', '2026-11-30']);
    expect(s[0].planifie).toBeCloseTo(12 + 8 + 10, 5); // alice 25-27, bob 25, camille 26-27
    expect(s[0].realise).toBeCloseTo(8 + 3 + 2 + 10, 5);
    expect(s[0].realiseFacturable).toBeCloseTo(23, 5);
    expect(s[1].realise).toBeCloseTo(8, 5);
  });

  it('F28-C7 période sans activité : semaines à 0', () => {
    const s = seriesRealiseParSemaine(projets, personnes, affectations, saisies, '2026-11-02', '2026-11-06', ctx);
    expect(s).toEqual([{ semaine: '2026-11-02', planifie: 0, realise: 0, realiseFacturable: 0 }]);
  });
});
