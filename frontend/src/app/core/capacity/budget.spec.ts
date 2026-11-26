import { describe, expect, it } from 'vitest';
import { Parametres } from '../domain/parametres.model';
import { Personne } from '../domain/personne.model';
import { Affectation } from '../domain/planning.model';
import { Projet } from '../domain/projet.model';
import { ContexteCapacite } from './capacite';
import { heuresPlanifieesProjet, montantPlanifieProjet, pourcentageBudgetPlanifie } from './budget';

// Semaine du lundi 2026-11-23 ; week-end 28-29.
const PARAMS: Parametres = { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 };

function personne(id: string, tauxHoraire: number | null, over: Partial<Personne> = {}): Personne {
  return {
    id, nom: id, email: `${id}@example.test`, profilId: 'pr1', competenceIds: [],
    equipeId: null, lieuId: null, heuresParJour: 8, tauxHoraire, type: 'salarie', archive: false, ...over,
  };
}
let seq = 0;
function affectation(over: Partial<Affectation> = {}): Affectation {
  seq++;
  return {
    id: `a${seq}`, personneId: 'alice', projetId: 'proj1', phaseId: null, tacheId: null, libelle: null,
    dateDebut: '2026-11-23', dateFin: '2026-11-27', heuresParJour: 4, statut: 'confirmee', note: '', ...over,
  };
}
function projet(over: Partial<Projet> = {}): Projet {
  return {
    id: 'proj1', nom: 'Projet', client: 'Client', couleur: '#0B7A75', chefDeProjetId: null,
    statut: 'confirme', dateDebut: '2026-11-01', dateFin: '2026-12-31',
    typeBudget: 'heures', budget: 100, facturable: true, description: '', ...over,
  };
}
function ctx(affectations: Affectation[]): ContexteCapacite {
  return { parametres: PARAMS, joursFeries: [], conges: [], affectations };
}

const ALICE = personne('alice', 50);
const BOB = personne('bob', null);

describe('heuresPlanifieesProjet', () => {
  it('F05-C4 somme les heures des affectations confirmées du projet (5 j × 4 h = 20 h)', () => {
    expect(heuresPlanifieesProjet('proj1', [ALICE], ctx([affectation()]))).toBe(20);
  });

  it('F05-C4 additionne plusieurs affectations et plusieurs personnes', () => {
    const c = ctx([
      affectation(),
      affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-24', heuresParJour: 3 }),
      affectation({ personneId: 'bob', dateDebut: '2026-11-25', dateFin: '2026-11-25', heuresParJour: 2 }),
    ]);
    expect(heuresPlanifieesProjet('proj1', [ALICE, BOB], c)).toBe(20 + 6 + 2);
  });

  it('F05-C4 les affectations provisoires ne comptent pas', () => {
    const c = ctx([affectation(), affectation({ statut: 'provisoire', heuresParJour: 8 })]);
    expect(heuresPlanifieesProjet('proj1', [ALICE], c)).toBe(20);
  });

  it("F05-C4 les affectations d'un autre projet ne comptent pas", () => {
    const c = ctx([affectation(), affectation({ projetId: 'proj2', heuresParJour: 8 })]);
    expect(heuresPlanifieesProjet('proj1', [ALICE], c)).toBe(20);
  });

  it('F05-C4 seuls les jours effectivement travaillés comptent (week-end, férié, congé total exclus)', () => {
    const c: ContexteCapacite = {
      parametres: PARAMS,
      joursFeries: [{ id: 'f1', lieuId: 'l1', date: '2026-11-25', libelle: 'Férié' }],
      conges: [{
        id: 'c1', personneId: 'alice', type: 'conges_payes', dateDebut: '2026-11-26', dateFin: '2026-11-26',
        heuresParJour: null, statut: 'approuve', note: '', motifRefus: null,
      }],
      affectations: [affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-29', heuresParJour: 4 })],
    };
    // lun, mar, ven travaillés (mer férié, jeu congé, sam/dim week-end) : 3 × 4 h
    expect(heuresPlanifieesProjet('proj1', [personne('alice', 50, { lieuId: 'l1' })], c)).toBe(12);
  });

  it('F05-C4 affectation uniquement sur un week-end : 0 h', () => {
    const c = ctx([affectation({ dateDebut: '2026-11-28', dateFin: '2026-11-29' })]);
    expect(heuresPlanifieesProjet('proj1', [ALICE], c)).toBe(0);
  });

  it('F05-C4 aucune affectation : 0 h', () => {
    expect(heuresPlanifieesProjet('proj1', [ALICE], ctx([]))).toBe(0);
  });

  it("F05-C4 une affectation dont la personne n'est pas dans la liste fournie est ignorée", () => {
    const c = ctx([affectation({ personneId: 'inconnu' })]);
    expect(heuresPlanifieesProjet('proj1', [ALICE], c)).toBe(0);
  });
});

describe('montantPlanifieProjet', () => {
  it('F05-C4 montant = Σ heures × taux horaire (20 h × 50 = 1000)', () => {
    expect(montantPlanifieProjet('proj1', [ALICE], ctx([affectation()]))).toBe(1000);
  });

  it('F05-C4 plusieurs personnes à des taux différents', () => {
    const c = ctx([
      affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-24', heuresParJour: 4 }),
      affectation({ personneId: 'bob', dateDebut: '2026-11-23', dateFin: '2026-11-23', heuresParJour: 8 }),
    ]);
    const bob80 = personne('bob', 80);
    expect(montantPlanifieProjet('proj1', [ALICE, bob80], c)).toBe(8 * 50 + 8 * 80);
  });

  it('F05-C4 taux horaire null → contribue 0', () => {
    const c = ctx([
      affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-23', heuresParJour: 4 }),
      affectation({ personneId: 'bob', dateDebut: '2026-11-23', dateFin: '2026-11-23', heuresParJour: 8 }),
    ]);
    expect(montantPlanifieProjet('proj1', [ALICE, BOB], c)).toBe(200);
  });

  it('F05-C4 seules les affectations confirmées du projet comptent', () => {
    const c = ctx([
      affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-23', heuresParJour: 4 }),
      affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-23', heuresParJour: 4, statut: 'provisoire' }),
      affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-23', heuresParJour: 4, projetId: 'proj2' }),
    ]);
    expect(montantPlanifieProjet('proj1', [ALICE], c)).toBe(200);
  });

  it('F05-C4 aucune affectation : 0', () => {
    expect(montantPlanifieProjet('proj1', [ALICE], ctx([]))).toBe(0);
  });
});

describe('pourcentageBudgetPlanifie', () => {
  it('F05-C4 type « heures » : heures planifiées / budget (20 h / 100 h → 20)', () => {
    expect(pourcentageBudgetPlanifie(projet({ typeBudget: 'heures', budget: 100 }), [ALICE], ctx([affectation()]))).toBe(20);
  });

  it("F05-C4 type « heures » : arrondi à l'entier (20 / 30 → 67 ; 10 / 30 → 33)", () => {
    expect(pourcentageBudgetPlanifie(projet({ budget: 30 }), [ALICE], ctx([affectation()]))).toBe(67);
    const c = ctx([affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-25', heuresParJour: 10 / 3 })]);
    expect(pourcentageBudgetPlanifie(projet({ budget: 30 }), [ALICE], c)).toBe(33);
  });

  it('F05-C4 type « heures » : les provisoires ne comptent pas', () => {
    const c = ctx([affectation(), affectation({ statut: 'provisoire', heuresParJour: 8 })]);
    expect(pourcentageBudgetPlanifie(projet({ budget: 100 }), [ALICE], c)).toBe(20);
  });

  it('F05-C4 type « montant » : montant planifié / budget (1000 / 2000 → 50)', () => {
    const p = projet({ typeBudget: 'montant', budget: 2000 });
    expect(pourcentageBudgetPlanifie(p, [ALICE], ctx([affectation()]))).toBe(50);
  });

  it('F05-C4 type « montant » : taux horaire null compte pour 0', () => {
    const p = projet({ typeBudget: 'montant', budget: 1000 });
    const c = ctx([
      affectation({ dateDebut: '2026-11-23', dateFin: '2026-11-23', heuresParJour: 4 }),
      affectation({ personneId: 'bob', dateDebut: '2026-11-23', dateFin: '2026-11-23', heuresParJour: 8 }),
    ]);
    expect(pourcentageBudgetPlanifie(p, [ALICE, BOB], c)).toBe(20);
  });

  it('F05-C4 le pourcentage peut dépasser 100 (heures : 20 h / 10 h → 200)', () => {
    expect(pourcentageBudgetPlanifie(projet({ budget: 10 }), [ALICE], ctx([affectation()]))).toBe(200);
  });

  it('F05-C4 type « aucun » : null (« — »)', () => {
    expect(pourcentageBudgetPlanifie(projet({ typeBudget: 'aucun', budget: 0 }), [ALICE], ctx([affectation()]))).toBeNull();
  });

  it('F05-C4 budget 0 (types « heures » et « montant ») : null, sans division par zéro', () => {
    expect(pourcentageBudgetPlanifie(projet({ typeBudget: 'heures', budget: 0 }), [ALICE], ctx([affectation()]))).toBeNull();
    expect(pourcentageBudgetPlanifie(projet({ typeBudget: 'montant', budget: 0 }), [ALICE], ctx([affectation()]))).toBeNull();
  });

  it('F05-C4 rien de planifié sur un budget non nul : 0', () => {
    expect(pourcentageBudgetPlanifie(projet({ budget: 100 }), [ALICE], ctx([]))).toBe(0);
  });

  it('F05-C4 ne prend en compte que les affectations du projet fourni', () => {
    const c = ctx([affectation(), affectation({ projetId: 'proj2', heuresParJour: 8 })]);
    expect(pourcentageBudgetPlanifie(projet({ id: 'proj1', budget: 100 }), [ALICE], c)).toBe(20);
  });
});
