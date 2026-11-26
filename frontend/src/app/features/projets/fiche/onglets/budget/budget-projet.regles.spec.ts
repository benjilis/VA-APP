import { describe, expect, it } from 'vitest';
import { ContexteCapacite } from '../../../../../core/capacity';
import { Parametres } from '../../../../../core/domain/parametres.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation, SaisieTemps } from '../../../../../core/domain/planning.model';
import { Phase, Projet } from '../../../../../core/domain/projet.model';
import { detailParPersonne, detailParPhase, seriesCumulees, syntheseBudget } from './budget-projet.regles';

const AUJOURDHUI = '2026-11-26'; // jeudi
const PARAMS: Parametres = { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 };

function personne(id: string, tauxHoraire: number | null): Personne {
  return {
    id, nom: id, email: `${id}@example.test`, profilId: 'pr1', competenceIds: [], equipeId: null, lieuId: null,
    heuresParJour: 7, tauxHoraire, type: 'salarie', archive: false,
  };
}
let seq = 0;
function affectation(over: Partial<Affectation>): Affectation {
  seq++;
  return {
    id: `a${seq}`, personneId: 'alice', projetId: 'p1', phaseId: null, tacheId: null, libelle: null,
    dateDebut: '2026-11-23', dateFin: '2026-11-25', heuresParJour: 4, statut: 'confirmee', note: '', ...over,
  };
}
function saisie(over: Partial<SaisieTemps>): SaisieTemps {
  seq++;
  return { id: `s${seq}`, personneId: 'alice', projetId: 'p1', affectationId: null, date: '2026-11-24', heures: 1, ...over };
}
function projet(over: Partial<Projet> = {}): Projet {
  return {
    id: 'p1', nom: 'Projet', client: 'Client', couleur: '#0B7A75', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'heures', budget: 100, facturable: true,
    description: '', ...over,
  };
}
function phase(id: string, budgetHeures: number | null): Phase {
  return { id, projetId: 'p1', nom: `Phase ${id}`, dateDebut: '2026-11-02', dateFin: '2026-12-18', couleur: '#0B7A75', budgetHeures };
}
function ctx(affectations: Affectation[]): ContexteCapacite {
  return { parametres: PARAMS, joursFeries: [], conges: [], affectations };
}

const ALICE = personne('alice', 50);
const BOB = personne('bob', null);
const PERSONNES = [ALICE, BOB];

// Jeu commun : Alice 12 h confirmées en P1 (3 j x 4 h), Bob 6 h en P2 (2 j x 3 h), 1 provisoire ignorée,
// 1 affectation d'un autre projet ignorée.
const AFF1 = affectation({ personneId: 'alice', phaseId: 'P1' });
const AFF2 = affectation({ personneId: 'bob', phaseId: 'P2', dateDebut: '2026-11-24', dateFin: '2026-11-25', heuresParJour: 3 });
const AFF_PROV = affectation({ personneId: 'alice', phaseId: 'P1', dateDebut: '2026-11-26', dateFin: '2026-11-27', heuresParJour: 5, statut: 'provisoire' });
const AFF_AUTRE = affectation({ personneId: 'alice', projetId: 'autre' });
const AFFECTATIONS = [AFF1, AFF2, AFF_PROV, AFF_AUTRE];
const SAISIES = [
  saisie({ personneId: 'alice', affectationId: AFF1.id, date: '2026-11-24', heures: 4 }),
  saisie({ personneId: 'alice', affectationId: null, date: AUJOURDHUI, heures: 2 }), // aujourd'hui inclus
  saisie({ personneId: 'alice', date: '2026-11-27', heures: 3 }), // futur : exclu
  saisie({ personneId: 'bob', affectationId: AFF2.id, date: '2026-11-25', heures: 1.5 }),
  saisie({ personneId: 'alice', projetId: 'autre', date: '2026-11-24', heures: 9 }), // autre projet : exclu
];

describe('syntheseBudget', () => {
  it('F21-C1 budget en heures : planifié (confirmées seules), réalisé à date (aujourd\'hui inclus), reste = budget - planifié', () => {
    const s = syntheseBudget(projet(), PERSONNES, AFFECTATIONS, SAISIES, ctx(AFFECTATIONS), AUJOURDHUI);
    expect(s.aucunBudget).toBe(false);
    expect(s.budgetHeures).toBe(100);
    expect(s.planifieHeures).toBe(18);
    expect(s.realiseHeures).toBe(7.5);
    expect(s.resteHeures).toBe(82);
    expect(s.depasse).toBe(false);
  });

  it('F21-C1 montants = heures x taux horaire de la personne ; personne sans taux → 0 et tauxManquant', () => {
    const s = syntheseBudget(projet(), PERSONNES, AFFECTATIONS, SAISIES, ctx(AFFECTATIONS), AUJOURDHUI);
    expect(s.planifieMontant).toBe(600); // 12 h x 50 + 6 h x 0
    expect(s.realiseMontant).toBe(300); // 6 h x 50 + 1,5 h x 0
    expect(s.tauxManquant).toBe(true);
  });

  it('F21-C1 cas limite : tauxManquant est faux quand toutes les personnes impliquées ont un taux', () => {
    const aff = [AFF1];
    const s = syntheseBudget(projet(), PERSONNES, aff, [SAISIES[0]], ctx(aff), AUJOURDHUI);
    expect(s.tauxManquant).toBe(false);
  });

  it('F21-C1 budget de type montant : budgetMontant et resteMontant (budget - planifié en DEVISE)', () => {
    const s = syntheseBudget(projet({ typeBudget: 'montant', budget: 1000 }), PERSONNES, AFFECTATIONS, SAISIES, ctx(AFFECTATIONS), AUJOURDHUI);
    expect(s.budgetMontant).toBe(1000);
    expect(s.resteMontant).toBe(400);
    expect(s.budgetHeures).toBeNull();
    expect(s.resteHeures).toBeNull();
    expect(s.planifieHeures).toBe(18);
  });

  it('F21-C1 cas limite : budget dépassé → reste négatif et depasse = true', () => {
    const s = syntheseBudget(projet({ budget: 10 }), PERSONNES, AFFECTATIONS, SAISIES, ctx(AFFECTATIONS), AUJOURDHUI);
    expect(s.resteHeures).toBe(-8);
    expect(s.depasse).toBe(true);
  });

  it('F21-C1 cas limite : un projet sans affectation ni saisie vaut 0 partout', () => {
    const s = syntheseBudget(projet(), PERSONNES, [], [], ctx([]), AUJOURDHUI);
    expect([s.planifieHeures, s.planifieMontant, s.realiseHeures, s.realiseMontant]).toEqual([0, 0, 0, 0]);
    expect(s.resteHeures).toBe(100);
    expect(s.tauxManquant).toBe(false);
  });

  it('F21-C4 projet sans budget : aucunBudget, pas de budget ni de reste, planifié et réalisé conservés', () => {
    const s = syntheseBudget(projet({ typeBudget: 'aucun', budget: 0 }), PERSONNES, AFFECTATIONS, SAISIES, ctx(AFFECTATIONS), AUJOURDHUI);
    expect(s.aucunBudget).toBe(true);
    expect(s.budgetHeures).toBeNull();
    expect(s.budgetMontant).toBeNull();
    expect(s.resteHeures).toBeNull();
    expect(s.resteMontant).toBeNull();
    expect(s.depasse).toBe(false);
    expect(s.planifieHeures).toBe(18);
    expect(s.realiseHeures).toBe(7.5);
  });
});

describe('detailParPhase', () => {
  const phases = [phase('P1', 60), phase('P2', null)];
  const lignes = () => detailParPhase(projet(), phases, PERSONNES, AFFECTATIONS, SAISIES, ctx(AFFECTATIONS), AUJOURDHUI);

  it('F21-C2 une ligne par phase du projet (même ordre) avec planifié, réalisé et reste en heures et en DEVISE', () => {
    const [p1, p2] = lignes();
    expect(p1).toMatchObject({ cle: 'P1', libelle: 'Phase P1', budgetHeures: 60, planifieHeures: 12, planifieMontant: 600, realiseHeures: 4, realiseMontant: 200, resteHeures: 48, tauxManquant: false });
    expect(p2).toMatchObject({ cle: 'P2', libelle: 'Phase P2', budgetHeures: null, planifieHeures: 6, planifieMontant: 0, realiseHeures: 1.5, realiseMontant: 0, resteHeures: null, tauxManquant: true });
  });

  it('F21-C2 cas limite : le réalisé sans affectation va dans une ligne « Sans phase » (cle « sans-phase »)', () => {
    const l = lignes();
    expect(l).toHaveLength(3);
    expect(l[2]).toMatchObject({ cle: 'sans-phase', libelle: 'Sans phase', planifieHeures: 0, realiseHeures: 2, realiseMontant: 100 });
  });

  it('F21-C2 cas limite : pas de ligne « Sans phase » sans activité, et les phases d\'un autre projet sont ignorées', () => {
    const l = detailParPhase(projet(), [...phases, { ...phase('PX', 5), projetId: 'autre' }], PERSONNES, [AFF1], [SAISIES[0]], ctx([AFF1]), AUJOURDHUI);
    expect(l.map((x) => x.cle)).toEqual(['P1', 'P2']);
  });
});

describe('detailParPersonne', () => {
  const lignes = () => detailParPersonne(projet(), PERSONNES, AFFECTATIONS, SAISIES, ctx(AFFECTATIONS), AUJOURDHUI);

  it('F21-C2 une ligne par personne ayant de l\'activité sur le projet (cle = id, libelle = nom) avec les mêmes colonnes', () => {
    const l = lignes();
    expect(l.map((x) => x.cle)).toEqual(['alice', 'bob']);
    expect(l[0]).toMatchObject({ libelle: 'alice', planifieHeures: 12, planifieMontant: 600, realiseHeures: 6, realiseMontant: 300, tauxManquant: false });
    expect(l[1]).toMatchObject({ libelle: 'bob', planifieHeures: 6, planifieMontant: 0, realiseHeures: 1.5, realiseMontant: 0, tauxManquant: true });
  });

  it('F21-C2 cas limite : une personne sans activité sur le projet n\'a pas de ligne', () => {
    const l = detailParPersonne(projet(), [ALICE, BOB, personne('carol', 40)], [AFF1], [SAISIES[0]], ctx([AFF1]), AUJOURDHUI);
    expect(l.map((x) => x.cle)).toEqual(['alice']);
  });
});

describe('seriesCumulees', () => {
  const p = projet({ dateDebut: '2026-11-09', dateFin: '2026-11-27', budget: 100 });
  const aff = [
    affectation({ dateDebut: '2026-11-09', dateFin: '2026-11-13', heuresParJour: 4 }), // 20 h semaine 1
    affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-24', heuresParJour: 4 }), // 8 h semaine 3
    affectation({ dateDebut: '2026-11-16', dateFin: '2026-11-16', heuresParJour: 4, statut: 'provisoire' }),
  ];
  const sai = [
    saisie({ date: '2026-11-10', heures: 6 }),
    saisie({ date: '2026-11-18', heures: 5 }),
    saisie({ date: '2026-11-27', heures: 3 }), // après aujourd'hui : exclu
  ];

  it('F21-C3 une entrée par semaine (lundi) du début à la fin du projet, avec le budget constant', () => {
    const s = seriesCumulees(p, PERSONNES, aff, sai, ctx(aff), AUJOURDHUI);
    expect(s.map((x) => x.semaine)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23']);
    expect(s.map((x) => x.budget)).toEqual([100, 100, 100]);
  });

  it('F21-C3 planifié cumulé (confirmées) et réalisé cumulé (jusqu\'à aujourd\'hui) en heures', () => {
    const s = seriesCumulees(p, PERSONNES, aff, sai, ctx(aff), AUJOURDHUI);
    expect(s.map((x) => x.planifieCumule)).toEqual([20, 20, 28]);
    expect(s.map((x) => x.realiseCumule)).toEqual([6, 11, 11]);
  });

  it('F21-C3 budget de type montant : séries exprimées en DEVISE (heures x taux)', () => {
    const s = seriesCumulees(projet({ ...p, typeBudget: 'montant', budget: 1000 }), PERSONNES, aff, sai, ctx(aff), AUJOURDHUI);
    expect(s.map((x) => x.budget)).toEqual([1000, 1000, 1000]);
    expect(s.map((x) => x.planifieCumule)).toEqual([1000, 1000, 1400]);
    expect(s.map((x) => x.realiseCumule)).toEqual([300, 550, 550]);
  });

  it('F21-C3 cas limite : sans budget la ligne budget vaut 0 ; sans activité les cumuls valent 0', () => {
    const s = seriesCumulees(projet({ ...p, typeBudget: 'aucun', budget: 0 }), PERSONNES, [], [], ctx([]), AUJOURDHUI);
    expect(s).toHaveLength(3);
    expect(s.every((x) => x.budget === 0 && x.planifieCumule === 0 && x.realiseCumule === 0)).toBe(true);
  });
});
