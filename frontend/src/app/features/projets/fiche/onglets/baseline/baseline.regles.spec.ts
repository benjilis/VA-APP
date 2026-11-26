import { ContexteCapacite } from '../../../../../core/capacity';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation } from '../../../../../core/domain/planning.model';
import { Baseline, Phase, Projet, Tache } from '../../../../../core/domain/projet.model';
import { comparer, construireBaseline } from './baseline.regles';

const projet: Projet = {
  id: 'p1', nom: 'Projet', client: 'C', couleur: '#000', chefDeProjetId: null, statut: 'confirme',
  dateDebut: '2026-11-02', dateFin: '2027-01-29', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
};
const phase = (id: string, extra: Partial<Phase> = {}): Phase => ({
  id, projetId: 'p1', nom: `Phase ${id}`, dateDebut: '2026-11-30', dateFin: '2026-12-04', couleur: '#111', budgetHeures: null, ...extra,
});
const tache = (id: string, extra: Partial<Tache> = {}): Tache => ({
  id, projetId: 'p1', phaseId: null, nom: `Tâche ${id}`, personneId: null,
  dateDebut: '2026-11-30', dateFin: '2026-12-04', heuresEstimees: 8, statut: 'a_faire', predecesseurIds: [], ...extra,
});
const personne: Personne = {
  id: 'pers1', nom: 'Test', email: 't@x.fr', profilId: 'pr', competenceIds: [], equipeId: null, lieuId: null,
  heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
};
const aff = (id: string, extra: Partial<Affectation>): Affectation => ({
  id, personneId: 'pers1', projetId: 'p1', phaseId: null, tacheId: null, libelle: null,
  dateDebut: '2026-11-30', dateFin: '2026-12-04', heuresParJour: 4, statut: 'confirmee', note: '', ...extra,
});
const ctx = (affectations: Affectation[]): ContexteCapacite => ({
  parametres: { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 },
  joursFeries: [], conges: [], affectations,
});

/** Contenu d'une baseline (forme renvoyée par `construireBaseline`) pour les tests de `comparer`. */
function contenu(c: {
  projet?: { dateDebut?: string; dateFin?: string; heures: number };
  phases?: [string, number, string][];
  taches?: [string, number, string][];
}): Omit<Baseline, 'id'> {
  return {
    projetId: 'p1', dateCreation: '2026-11-10',
    projet: { dateDebut: '2026-11-02', dateFin: '2027-01-29', ...(c.projet ?? { heures: 0 }) },
    phases: (c.phases ?? []).map(([phaseId, heures, dateFin]) => ({ phaseId, nom: `Phase ${phaseId}`, dateDebut: '2026-11-30', dateFin, heures })),
    taches: (c.taches ?? []).map(([tacheId, heures, dateFin]) => ({ tacheId, nom: `Tâche ${tacheId}`, dateDebut: '2026-11-30', dateFin, heures })),
  };
}
const ligne = (lignes: ReturnType<typeof comparer>, type: string, id: string) => lignes.find((l) => l.type === type && l.cibleId === id)!;

describe('baseline.regles - construireBaseline', () => {
  const phases = [phase('ph1'), phase('ph2', { dateDebut: '2026-12-07', dateFin: '2026-12-11' }), phase('autre', { projetId: 'p2' })];
  const taches = [
    tache('t1', { phaseId: 'ph1' }),
    tache('t2', { phaseId: 'ph2', dateDebut: '2026-12-07', dateFin: '2026-12-11' }),
    tache('tx', { projetId: 'p2' }),
  ];
  const affectations = [
    aff('a1', { phaseId: 'ph1', tacheId: 't1' }), // 20 h
    aff('a2', { phaseId: 'ph2', tacheId: 't2', dateDebut: '2026-12-07', dateFin: '2026-12-11', heuresParJour: 8 }), // 40 h
    aff('a3', { phaseId: 'ph1', statut: 'provisoire', heuresParJour: 10 }), // ignorée (provisoire)
    aff('a4', { projetId: 'p2', phaseId: 'autre' }), // autre projet, ignorée
  ];

  it('F16-C1 enregistre le projet, la date du jour, les dates et heures planifiées du projet, des phases et des tâches', () => {
    const b = construireBaseline(projet, phases, taches, affectations, [personne], ctx(affectations), '2026-11-26');
    expect(b.projetId).toBe('p1');
    expect(b.dateCreation).toBe('2026-11-26');
    expect(b.projet).toEqual({ dateDebut: '2026-11-02', dateFin: '2027-01-29', heures: 60 });
    expect(b.phases).toEqual([
      { phaseId: 'ph1', nom: 'Phase ph1', dateDebut: '2026-11-30', dateFin: '2026-12-04', heures: 20 },
      { phaseId: 'ph2', nom: 'Phase ph2', dateDebut: '2026-12-07', dateFin: '2026-12-11', heures: 40 },
    ]);
    expect(b.taches.map((x) => [x.tacheId, x.nom, x.dateDebut, x.dateFin, x.heures])).toEqual([
      ['t1', 'Tâche t1', '2026-11-30', '2026-12-04', 20],
      ['t2', 'Tâche t2', '2026-12-07', '2026-12-11', 40],
    ]);
  });

  it('F16-C1 limite : sans affectation les heures valent 0 ; sans phase ni tâche les listes sont vides', () => {
    const b = construireBaseline(projet, [], [], [], [personne], ctx([]), '2026-11-26');
    expect(b.projet.heures).toBe(0);
    expect(b.phases).toEqual([]);
    expect(b.taches).toEqual([]);
  });

  it("F16-C1 limite : les heures d'une phase ne comptent que les affectations confirmées dont phaseId est la phase", () => {
    const b = construireBaseline(projet, phases, taches, affectations, [personne], ctx(affectations), '2026-11-26');
    expect(b.phases.find((p) => p.phaseId === 'ph1')!.heures).toBe(20); // la provisoire de 50 h est exclue
  });
});

describe('baseline.regles - comparer', () => {
  it("F16-C2 écart d'heures en h et en %, écart de fin en jours (retard positif)", () => {
    const l = comparer(
      { id: 'b', ...contenu({ phases: [['ph1', 100, '2026-12-04']], taches: [['t1', 50, '2026-12-04']] }) },
      contenu({ phases: [['ph1', 120, '2026-12-11']], taches: [['t1', 50, '2026-12-04']] }),
    );
    expect(ligne(l, 'phase', 'ph1')).toMatchObject({
      nom: 'Phase ph1', heuresBaseline: 100, heuresPlanifiees: 120, ecartHeures: 20, ecartPourcent: 20,
      finBaseline: '2026-12-04', finActuelle: '2026-12-11', ecartJours: 7,
    });
    expect(ligne(l, 'tache', 't1')).toMatchObject({ heuresBaseline: 50, heuresPlanifiees: 50, ecartHeures: 0, ecartPourcent: 0, ecartJours: 0 });
  });

  it('F16-C2 comparer produit aussi la ligne du projet (type « projet », cibleId = projetId)', () => {
    const l = comparer(
      { id: 'b', ...contenu({ projet: { heures: 200, dateFin: '2027-01-29' } }) },
      contenu({ projet: { heures: 210, dateFin: '2027-02-05' } }),
    );
    expect(ligne(l, 'projet', 'p1')).toMatchObject({ heuresBaseline: 200, heuresPlanifiees: 210, ecartHeures: 10, ecartPourcent: 5, ecartJours: 7 });
  });

  it("F16-C2 écart négatif (moins d'heures, fin plus tôt)", () => {
    const l = comparer({ id: 'b', ...contenu({ taches: [['t1', 40, '2026-12-11']] }) }, contenu({ taches: [['t1', 30, '2026-12-04']] }));
    expect(ligne(l, 'tache', 't1')).toMatchObject({ ecartHeures: -10, ecartPourcent: -25, ecartJours: -7 });
  });

  it("F16-C3 alerte : écart d'heures > 10 % (110 → pas d'alerte, 111 → alerte)", () => {
    const base = { id: 'b', ...contenu({ taches: [['t1', 100, '2026-12-04'], ['t2', 100, '2026-12-04']] }) };
    const l = comparer(base, contenu({ taches: [['t1', 110, '2026-12-04'], ['t2', 111, '2026-12-04']] }));
    expect(ligne(l, 'tache', 't1').alerte).toBe(false);
    expect(ligne(l, 'tache', 't2').alerte).toBe(true);
  });

  it("F16-C3 alerte : retard > 0 jour même sans écart d'heures ; avance ou égalité sans alerte", () => {
    const base = { id: 'b', ...contenu({ taches: [['t1', 10, '2026-12-04'], ['t2', 10, '2026-12-04'], ['t3', 10, '2026-12-04']] }) };
    const l = comparer(base, contenu({ taches: [['t1', 10, '2026-12-05'], ['t2', 10, '2026-12-04'], ['t3', 10, '2026-12-03']] }));
    expect(ligne(l, 'tache', 't1').alerte).toBe(true);
    expect(ligne(l, 'tache', 't2').alerte).toBe(false);
    expect(ligne(l, 'tache', 't3').alerte).toBe(false);
  });

  it('F16-C3 limite : baseline à 0 h et 0 h planifiée → pourcentage null, pas d\'alerte', () => {
    const l = comparer({ id: 'b', ...contenu({ taches: [['t1', 0, '2026-12-04']] }) }, contenu({ taches: [['t1', 0, '2026-12-04']] }));
    expect(ligne(l, 'tache', 't1')).toMatchObject({ ecartHeures: 0, ecartPourcent: null, alerte: false });
  });

  it("F16-C3 écart d'heures négatif de plus de 10 % en valeur absolue → alerte (choix : valeur absolue)", () => {
    const l = comparer({ id: 'b', ...contenu({ taches: [['t1', 100, '2026-12-04']] }) }, contenu({ taches: [['t1', 80, '2026-12-04']] }));
    expect(ligne(l, 'tache', 't1').alerte).toBe(true);
  });

  it('F16 cas limite : élément créé après la baseline → état « ajoute », colonnes baseline nulles, pas d\'alerte', () => {
    const l = comparer({ id: 'b', ...contenu({}) }, contenu({ phases: [['ph9', 30, '2026-12-11']], taches: [['t9', 12, '2026-12-11']] }));
    for (const x of [ligne(l, 'tache', 't9'), ligne(l, 'phase', 'ph9')]) {
      expect(x).toMatchObject({
        etat: 'ajoute', heuresBaseline: null, finBaseline: null, ecartHeures: null, ecartPourcent: null, ecartJours: null, alerte: false,
      });
    }
    expect(ligne(l, 'tache', 't9')).toMatchObject({ heuresPlanifiees: 12, finActuelle: '2026-12-11', nom: 'Tâche t9' });
  });

  it('F16 cas limite : élément supprimé depuis la baseline → état « supprime », valeurs actuelles nulles, nom conservé', () => {
    const l = comparer({ id: 'b', ...contenu({ phases: [['ph0', 30, '2026-12-11']], taches: [['t0', 12, '2026-12-11']] }) }, contenu({}));
    for (const x of [ligne(l, 'tache', 't0'), ligne(l, 'phase', 'ph0')]) {
      expect(x).toMatchObject({ etat: 'supprime', heuresPlanifiees: null, finActuelle: null, ecartHeures: null, ecartPourcent: null, ecartJours: null, alerte: false });
    }
    expect(ligne(l, 'tache', 't0')).toMatchObject({ nom: 'Tâche t0', heuresBaseline: 12, finBaseline: '2026-12-11' });
  });

  it('F16-C2 éléments présents des deux côtés → état « inchange »', () => {
    const l = comparer({ id: 'b', ...contenu({ taches: [['t1', 5, '2026-12-04']] }) }, contenu({ taches: [['t1', 5, '2026-12-04']] }));
    expect(ligne(l, 'tache', 't1').etat).toBe('inchange');
  });
});
