import { describe, expect, it } from 'vitest';
import { SEUIL_SOUS_UTILISATION } from '../domain/constantes';
import { Parametres } from '../domain/parametres.model';
import { Personne } from '../domain/personne.model';
import { Affectation, Conge } from '../domain/planning.model';
import { JourFerie } from '../domain/referentiel.model';
import { capaciteJour, capacitePeriode, ContexteCapacite, heuresAffectation } from './capacite';

// Semaine de référence : lundi 2026-11-23 au vendredi 2026-11-27 ; week-end 28 et 29 ; lundi suivant 30.
const LUN = '2026-11-23';
const MAR = '2026-11-24';
const MER = '2026-11-25';
const JEU = '2026-11-26';
const VEN = '2026-11-27';
const SAM = '2026-11-28';
const DIM = '2026-11-29';

const PARAMS: Parametres = { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 };

function personne(over: Partial<Personne> = {}): Personne {
  return {
    id: 'p1', nom: 'Alice', email: 'alice@example.test', profilId: 'pr1', competenceIds: [],
    equipeId: null, lieuId: 'l-fr', heuresParJour: 6, tauxHoraire: 50, type: 'salarie', archive: false,
    ...over,
  };
}
let seq = 0;
function affectation(over: Partial<Affectation> = {}): Affectation {
  seq++;
  return {
    id: `a${seq}`, personneId: 'p1', projetId: 'proj1', phaseId: null, tacheId: null, libelle: null,
    dateDebut: LUN, dateFin: LUN, heuresParJour: 4, statut: 'confirmee', note: '', ...over,
  };
}
function conge(over: Partial<Conge> = {}): Conge {
  seq++;
  return {
    id: `c${seq}`, personneId: 'p1', type: 'conges_payes', dateDebut: LUN, dateFin: LUN,
    heuresParJour: null, statut: 'approuve', note: '', motifRefus: null, ...over,
  };
}
function ferie(date: string, lieuId = 'l-fr'): JourFerie {
  seq++;
  return { id: `f${seq}`, lieuId, date, libelle: 'Férié' };
}
function ctx(over: Partial<ContexteCapacite> = {}): ContexteCapacite {
  return { parametres: PARAMS, joursFeries: [], conges: [], affectations: [], ...over };
}

describe('capaciteJour', () => {
  it('F08-C1 jour ouvré sans férié ni congé : capacité brute = heures/jour de la personne', () => {
    const r = capaciteJour(personne({ heuresParJour: 6 }), MAR, ctx());
    expect(r.date).toBe(MAR);
    expect(r.capaciteBrute).toBe(6);
    expect(r.planifieConfirme).toBe(0);
    expect(r.planifieProvisoire).toBe(0);
    expect(r.surallocation).toBe(false);
  });

  it('F08-C1 jour non ouvré (samedi, dimanche) : capacité 0', () => {
    expect(capaciteJour(personne(), SAM, ctx()).capaciteBrute).toBe(0);
    expect(capaciteJour(personne(), DIM, ctx()).capaciteBrute).toBe(0);
  });

  it('F08-C1 les jours ouvrés viennent de parametres.joursOuvres (samedi ouvré, mercredi non ouvré)', () => {
    const c = ctx({ parametres: { ...PARAMS, joursOuvres: [1, 2, 4, 5, 6] } });
    expect(capaciteJour(personne(), SAM, c).capaciteBrute).toBe(6);
    expect(capaciteJour(personne(), MER, c).capaciteBrute).toBe(0);
  });

  it('F08-C1 jour férié du lieu de la personne : capacité 0', () => {
    expect(capaciteJour(personne(), MER, ctx({ joursFeries: [ferie(MER, 'l-fr')] })).capaciteBrute).toBe(0);
  });

  it("F08-C1 un férié d'un autre lieu est sans effet", () => {
    expect(capaciteJour(personne(), MER, ctx({ joursFeries: [ferie(MER, 'l-autre')] })).capaciteBrute).toBe(6);
  });

  it("F08-C1 personne sans lieu : aucun férié ne s'applique", () => {
    const r = capaciteJour(personne({ lieuId: null }), MER, ctx({ joursFeries: [ferie(MER, 'l-fr')] }));
    expect(r.capaciteBrute).toBe(6);
  });

  it('F08-C1 congé approuvé journée entière : capacité 0', () => {
    const r = capaciteJour(personne(), MER, ctx({ conges: [conge({ dateDebut: MAR, dateFin: JEU })] }));
    expect(r.capaciteBrute).toBe(0);
  });

  it('F08-C1 congé approuvé partiel de 2 h sur 6 h : capacité 4 h', () => {
    const r = capaciteJour(personne(), MER, ctx({ conges: [conge({ dateDebut: MER, dateFin: MER, heuresParJour: 2 })] }));
    expect(r.capaciteBrute).toBe(4);
  });

  it('F08-C1 congé partiel supérieur à la capacité : minimum 0', () => {
    const r = capaciteJour(personne({ heuresParJour: 4 }), MER, ctx({ conges: [conge({ dateDebut: MER, dateFin: MER, heuresParJour: 6 })] }));
    expect(r.capaciteBrute).toBe(0);
  });

  it("F08-C1 le congé ne touche que les jours qu'il couvre", () => {
    const c = ctx({ conges: [conge({ dateDebut: MER, dateFin: MER })] });
    expect(capaciteJour(personne(), MAR, c).capaciteBrute).toBe(6);
    expect(capaciteJour(personne(), JEU, c).capaciteBrute).toBe(6);
  });

  it("F08-C1 le congé d'une autre personne est sans effet", () => {
    const r = capaciteJour(personne(), MER, ctx({ conges: [conge({ personneId: 'autre', dateDebut: MER, dateFin: MER })] }));
    expect(r.capaciteBrute).toBe(6);
  });

  it('F17-C3 un congé en attente ou refusé ne réduit pas la capacité', () => {
    const c = ctx({
      conges: [
        conge({ dateDebut: MER, dateFin: MER, statut: 'en_attente' }),
        conge({ dateDebut: MER, dateFin: MER, statut: 'refuse', motifRefus: 'non' }),
      ],
    });
    expect(capaciteJour(personne(), MER, c).capaciteBrute).toBe(6);
  });

  it('F08-C3 affectation confirmée et provisoire du même jour comptées à part', () => {
    const c = ctx({
      affectations: [
        affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 3, statut: 'confirmee' }),
        affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 2, statut: 'provisoire' }),
      ],
    });
    const r = capaciteJour(personne(), MAR, c);
    expect(r.planifieConfirme).toBe(3);
    expect(r.planifieProvisoire).toBe(2);
  });

  it("F08-C6 deux affectations confirmées le même jour : les heures s'additionnent", () => {
    const c = ctx({
      affectations: [
        affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 3 }),
        affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 2 }),
      ],
    });
    expect(capaciteJour(personne(), MAR, c).planifieConfirme).toBe(5);
    expect(capaciteJour(personne(), MER, c).planifieConfirme).toBe(3);
  });

  it("F08-C3 une affectation hors de ses dates ou d'une autre personne n'est pas comptée", () => {
    const c = ctx({
      affectations: [
        affectation({ dateDebut: MAR, dateFin: MAR }),
        affectation({ personneId: 'autre', dateDebut: MER, dateFin: MER }),
      ],
    });
    expect(capaciteJour(personne(), MER, c).planifieConfirme).toBe(0);
    expect(capaciteJour(personne(), JEU, c).planifieConfirme).toBe(0);
  });

  it('F08-C3 jour non ouvré : rien de planifié (confirmé comme provisoire)', () => {
    const c = ctx({
      affectations: [
        affectation({ dateDebut: VEN, dateFin: DIM, heuresParJour: 4 }),
        affectation({ dateDebut: VEN, dateFin: DIM, heuresParJour: 4, statut: 'provisoire' }),
      ],
    });
    const r = capaciteJour(personne(), SAM, c);
    expect(r.planifieConfirme).toBe(0);
    expect(r.planifieProvisoire).toBe(0);
    expect(r.surallocation).toBe(false);
  });

  it('F08-C3 / F08-C6 jour férié : rien de planifié', () => {
    const c = ctx({
      joursFeries: [ferie(MER)],
      affectations: [affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 4 })],
    });
    const r = capaciteJour(personne(), MER, c);
    expect(r.capaciteBrute).toBe(0);
    expect(r.planifieConfirme).toBe(0);
    expect(r.surallocation).toBe(false);
    expect(capaciteJour(personne(), JEU, c).planifieConfirme).toBe(4);
  });

  it('F08-C3 / F08-C6 congé total : rien de planifié ce jour', () => {
    const c = ctx({
      conges: [conge({ dateDebut: MER, dateFin: MER })],
      affectations: [affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 4, statut: 'provisoire' })],
    });
    const r = capaciteJour(personne(), MER, c);
    expect(r.capaciteBrute).toBe(0);
    expect(r.planifieProvisoire).toBe(0);
    expect(r.surallocation).toBe(false);
  });

  it("F08-C3 / F08-C6 congé partiel : l'affectation reste comptée en entier (seul le congé total la neutralise)", () => {
    const c = ctx({
      conges: [conge({ dateDebut: MER, dateFin: MER, heuresParJour: 2 })],
      affectations: [affectation({ dateDebut: MER, dateFin: MER, heuresParJour: 4 })],
    });
    const r = capaciteJour(personne(), MER, c);
    expect(r.capaciteBrute).toBe(4);
    expect(r.planifieConfirme).toBe(4);
    expect(r.surallocation).toBe(false);
  });

  it('F08-C3 un congé en attente ne neutralise pas les heures planifiées', () => {
    const c = ctx({
      conges: [conge({ dateDebut: MER, dateFin: MER, statut: 'en_attente' })],
      affectations: [affectation({ dateDebut: MER, dateFin: MER, heuresParJour: 4 })],
    });
    expect(capaciteJour(personne(), MER, c).planifieConfirme).toBe(4);
  });

  it("F08-C5 surallocation d'un jour : confirmé > capacité brute", () => {
    const c = ctx({ affectations: [affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 8 })] });
    expect(capaciteJour(personne({ heuresParJour: 6 }), MAR, c).surallocation).toBe(true);
  });

  it('F08-C5 confirmé égal à la capacité brute : pas de surallocation (limite)', () => {
    const c = ctx({ affectations: [affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 6 })] });
    expect(capaciteJour(personne({ heuresParJour: 6 }), MAR, c).surallocation).toBe(false);
  });

  it('F08-C5 / F10-C1 les provisoires ne provoquent pas de surallocation', () => {
    const c = ctx({ affectations: [affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 10, statut: 'provisoire' })] });
    expect(capaciteJour(personne({ heuresParJour: 6 }), MAR, c).surallocation).toBe(false);
  });

  it('F08-C5 congé partiel qui réduit la capacité sous le confirmé : surallocation', () => {
    const c = ctx({
      conges: [conge({ dateDebut: MAR, dateFin: MAR, heuresParJour: 3 })],
      affectations: [affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 4 })],
    });
    expect(capaciteJour(personne({ heuresParJour: 6 }), MAR, c).surallocation).toBe(true);
  });

  it('F08-C6 temps partiel (4 h/j) : capacité journalière 4 h', () => {
    expect(capaciteJour(personne({ heuresParJour: 4 }), MAR, ctx()).capaciteBrute).toBe(4);
  });
});

describe('capacitePeriode', () => {
  it('F08-C6 semaine normale : 5 jours, brute 30 h, nette 24 h, rien de planifié', () => {
    const r = capacitePeriode(personne(), LUN, VEN, ctx());
    expect(r.personneId).toBe('p1');
    expect(r.jours.map((j) => j.date)).toEqual([LUN, MAR, MER, JEU, VEN]);
    expect(r.capaciteBrute).toBe(30);
    expect(r.capaciteNette).toBe(24);
    expect(r.planifieConfirme).toBe(0);
    expect(r.planifieProvisoire).toBe(0);
    expect(r.heuresConge).toBe(0);
  });

  it('F08-C1 les jours de la période valent capaciteJour de chaque date', () => {
    const c = ctx({
      joursFeries: [ferie(MER)],
      affectations: [affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 4 })],
    });
    const p = personne();
    const r = capacitePeriode(p, LUN, DIM, c);
    expect(r.jours).toHaveLength(7);
    expect(r.jours).toEqual(r.jours.map((j) => capaciteJour(p, j.date, c)));
  });

  it('F08-C2 exemple de référence : 8 personnes à 6 h/j sur 5 jours, taux 80 % → brute 240 h, nette 192 h', () => {
    const equipe = Array.from({ length: 8 }, (_, i) => personne({ id: `p${i + 1}`, heuresParJour: 6 }));
    const c = ctx({ parametres: { ...PARAMS, tauxUtilisationCible: 80 } });
    const periodes = equipe.map((p) => capacitePeriode(p, LUN, VEN, c));
    expect(periodes.reduce((s, p) => s + p.capaciteBrute, 0)).toBe(240);
    expect(periodes.reduce((s, p) => s + p.capaciteNette, 0)).toBeCloseTo(192, 6);
  });

  it('F08-C2 capacité nette = brute × taux cible / 100 (taux 50 %, 100 %)', () => {
    expect(capacitePeriode(personne(), LUN, VEN, ctx({ parametres: { ...PARAMS, tauxUtilisationCible: 50 } })).capaciteNette).toBe(15);
    expect(capacitePeriode(personne(), LUN, VEN, ctx({ parametres: { ...PARAMS, tauxUtilisationCible: 100 } })).capaciteNette).toBe(30);
  });

  it('F08-C2 capacité nulle → nette nulle', () => {
    const r = capacitePeriode(personne(), SAM, DIM, ctx());
    expect(r.capaciteBrute).toBe(0);
    expect(r.capaciteNette).toBe(0);
  });

  it('F08-C6 jour férié : la capacité de la période perd le jour (4 jours × 6 h)', () => {
    const r = capacitePeriode(personne(), LUN, VEN, ctx({ joursFeries: [ferie(MER)] }));
    expect(r.capaciteBrute).toBe(24);
    expect(r.capaciteNette).toBeCloseTo(19.2, 6);
  });

  it('F08-C6 congé total : 1 jour de congé → capacité 24 h, heuresConge 6', () => {
    const r = capacitePeriode(personne(), LUN, VEN, ctx({ conges: [conge({ dateDebut: MER, dateFin: MER })] }));
    expect(r.capaciteBrute).toBe(24);
    expect(r.heuresConge).toBe(6);
  });

  it('F08-C6 congé partiel : 2 h le mercredi → capacité 28 h, heuresConge 2', () => {
    const r = capacitePeriode(personne(), LUN, VEN, ctx({ conges: [conge({ dateDebut: MER, dateFin: MER, heuresParJour: 2 })] }));
    expect(r.capaciteBrute).toBe(28);
    expect(r.heuresConge).toBe(2);
  });

  it('F08-C1 heuresConge cumule congé total et congé partiel de la période', () => {
    const r = capacitePeriode(personne(), LUN, VEN, ctx({
      conges: [
        conge({ dateDebut: LUN, dateFin: LUN }),
        conge({ dateDebut: MAR, dateFin: MER, heuresParJour: 2 }),
      ],
    }));
    expect(r.heuresConge).toBe(6 + 2 + 2);
    expect(r.capaciteBrute).toBe(30 - 10);
  });

  it('F17-C3 congé en attente ou refusé : capacité et heuresConge inchangés', () => {
    const r = capacitePeriode(personne(), LUN, VEN, ctx({
      conges: [
        conge({ dateDebut: LUN, dateFin: MAR, statut: 'en_attente' }),
        conge({ dateDebut: MER, dateFin: JEU, statut: 'refuse', motifRefus: 'non' }),
      ],
    }));
    expect(r.capaciteBrute).toBe(30);
    expect(r.heuresConge).toBe(0);
  });

  it('F08-C6 temps partiel (4 h/j) : brute 20 h sur la semaine, 4 h/j planifiées → taux 100', () => {
    const c = ctx({ affectations: [affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 4 })] });
    const r = capacitePeriode(personne({ heuresParJour: 4 }), LUN, VEN, c);
    expect(r.capaciteBrute).toBe(20);
    expect(r.planifieConfirme).toBe(20);
    expect(r.tauxUtilisation).toBe(100);
    expect(r.statut).toBe('normal');
  });

  it('F08-C3 planifié confirmé et provisoire de la période comptés à part', () => {
    const c = ctx({
      affectations: [
        affectation({ dateDebut: LUN, dateFin: MER, heuresParJour: 4 }),
        affectation({ dateDebut: JEU, dateFin: VEN, heuresParJour: 3, statut: 'provisoire' }),
      ],
    });
    const r = capacitePeriode(personne(), LUN, VEN, c);
    expect(r.planifieConfirme).toBe(12);
    expect(r.planifieProvisoire).toBe(6);
  });

  it('F08-C6 affectation à cheval sur deux périodes : seuls les jours de chaque période comptent', () => {
    // du mer 25/11 au ven 04/12 à 4 h/j : 25,26,27 (3 j) puis 30/11,1,2,3,4 (5 j)
    const c = ctx({ affectations: [affectation({ dateDebut: MER, dateFin: '2026-12-04', heuresParJour: 4 })] });
    const p = personne();
    const s1 = capacitePeriode(p, LUN, DIM, c);
    const s2 = capacitePeriode(p, '2026-11-30', '2026-12-06', c);
    expect(s1.planifieConfirme).toBe(12);
    expect(s2.planifieConfirme).toBe(20);
    expect(s1.planifieConfirme + s2.planifieConfirme).toBe(32);
  });

  it('F08-C6 deux affectations le même jour : somme sur la période', () => {
    const c = ctx({
      affectations: [
        affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 3 }),
        affectation({ projetId: 'proj2', dateDebut: MAR, dateFin: MAR, heuresParJour: 2 }),
      ],
    });
    const r = capacitePeriode(personne(), LUN, VEN, c);
    expect(r.planifieConfirme).toBe(17);
    expect(r.jours.find((j) => j.date === MAR)?.planifieConfirme).toBe(5);
  });

  it('F08-C6 affectation uniquement sur un week-end : 0 h planifiée', () => {
    const c = ctx({
      affectations: [
        affectation({ dateDebut: SAM, dateFin: DIM, heuresParJour: 5 }),
        affectation({ dateDebut: SAM, dateFin: DIM, heuresParJour: 5, statut: 'provisoire' }),
      ],
    });
    const r = capacitePeriode(personne(), SAM, DIM, c);
    expect(r.planifieConfirme).toBe(0);
    expect(r.planifieProvisoire).toBe(0);
  });

  it('F08-C3 les affectations des autres personnes sont ignorées', () => {
    const c = ctx({ affectations: [affectation({ personneId: 'autre', dateDebut: LUN, dateFin: VEN })] });
    expect(capacitePeriode(personne(), LUN, VEN, c).planifieConfirme).toBe(0);
  });

  it("F08-C4 taux d'utilisation = confirmé / brute × 100 (15 h / 30 h → 50)", () => {
    const c = ctx({ affectations: [affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 3 })] });
    expect(capacitePeriode(personne(), LUN, VEN, c).tauxUtilisation).toBe(50);
  });

  it("F08-C4 le taux est arrondi à l'entier (10/30 → 33, 20/30 → 67)", () => {
    const un = ctx({ affectations: [
      affectation({ dateDebut: LUN, dateFin: LUN, heuresParJour: 6 }),
      affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 4 }),
    ] });
    expect(capacitePeriode(personne(), LUN, VEN, un).tauxUtilisation).toBe(33);
    const deux = ctx({ affectations: [
      affectation({ dateDebut: LUN, dateFin: LUN, heuresParJour: 6 }),
      affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 6 }),
      affectation({ dateDebut: MER, dateFin: MER, heuresParJour: 6 }),
      affectation({ dateDebut: JEU, dateFin: JEU, heuresParJour: 2 }),
    ] });
    expect(capacitePeriode(personne(), LUN, VEN, deux).tauxUtilisation).toBe(67);
  });

  it('F08-C4 le taux peut dépasser 100', () => {
    const c = ctx({ affectations: [affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 9 })] });
    expect(capacitePeriode(personne(), LUN, VEN, c).tauxUtilisation).toBe(150);
  });

  it('F08-C4 capacité 0 : taux null (affiché « — »)', () => {
    expect(capacitePeriode(personne(), SAM, DIM, ctx()).tauxUtilisation).toBeNull();
    const toutEnConge = ctx({ conges: [conge({ dateDebut: LUN, dateFin: VEN })] });
    expect(capacitePeriode(personne(), LUN, VEN, toutEnConge).tauxUtilisation).toBeNull();
  });

  it("F08-C4 / F10-C1 les provisoires n'entrent pas dans le taux", () => {
    const c = ctx({
      affectations: [
        affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 3 }),
        affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 2, statut: 'provisoire' }),
      ],
    });
    const r = capacitePeriode(personne(), LUN, VEN, c);
    expect(r.tauxUtilisation).toBe(50);
    expect(r.planifieProvisoire).toBe(10);
  });

  it('F08-C5 statut « surallocation » si au moins un jour est en surallocation, même avec un taux modéré', () => {
    const c = ctx({ affectations: [affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 8 })] });
    const r = capacitePeriode(personne(), LUN, VEN, c);
    expect(r.jours.filter((j) => j.surallocation).map((j) => j.date)).toEqual([MAR]);
    expect(r.tauxUtilisation).toBe(27);
    expect(r.statut).toBe('surallocation');
  });

  it('F08-C5 statut « sous_utilisation » si taux < SEUIL_SOUS_UTILISATION', () => {
    expect(SEUIL_SOUS_UTILISATION).toBe(50);
    // 10 h/j sur 5 jours = 50 h ; 24 h planifiées → 48 %
    const c = ctx({ affectations: [
      affectation({ dateDebut: LUN, dateFin: LUN, heuresParJour: 10 }),
      affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 10 }),
      affectation({ dateDebut: MER, dateFin: MER, heuresParJour: 4 }),
    ] });
    const r = capacitePeriode(personne({ heuresParJour: 10 }), LUN, VEN, c);
    expect(r.tauxUtilisation).toBe(48);
    expect(r.statut).toBe('sous_utilisation');
  });

  it('F08-C5 taux égal au seuil (50 %) : statut « normal » (limite)', () => {
    const c = ctx({ affectations: [affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 3 })] });
    const r = capacitePeriode(personne(), LUN, VEN, c);
    expect(r.tauxUtilisation).toBe(50);
    expect(r.statut).toBe('normal');
  });

  it('F08-C5 taux normal (80 %) : statut « normal »', () => {
    const c = ctx({ affectations: [affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 4.8 })] });
    const r = capacitePeriode(personne(), LUN, VEN, c);
    expect(r.tauxUtilisation).toBe(80);
    expect(r.statut).toBe('normal');
  });

  it('F08-C5 taux null (capacité 0) : statut « normal »', () => {
    const r = capacitePeriode(personne(), SAM, DIM, ctx());
    expect(r.tauxUtilisation).toBeNull();
    expect(r.statut).toBe('normal');
  });

  it("F08-C5 la surallocation d'un jour l'emporte sur la sous-utilisation", () => {
    // 5 jours à 10 h/j ; un jour à 12 h (surallocation), taux 24 % (< seuil)
    const c = ctx({ affectations: [affectation({ dateDebut: LUN, dateFin: LUN, heuresParJour: 12 })] });
    const r = capacitePeriode(personne({ heuresParJour: 10 }), LUN, VEN, c);
    expect(r.tauxUtilisation).toBe(24);
    expect(r.statut).toBe('surallocation');
  });

  it("F08-C1 période d'un seul jour", () => {
    const r = capacitePeriode(personne(), MAR, MAR, ctx());
    expect(r.jours).toHaveLength(1);
    expect(r.capaciteBrute).toBe(6);
  });
});

describe('heuresAffectation', () => {
  it("F08-C6 total sur la période de l'affectation : mer 25/11 → ven 04/12 à 4 h/j = 8 jours ouvrés = 32 h", () => {
    const a = affectation({ dateDebut: MER, dateFin: '2026-12-04', heuresParJour: 4 });
    expect(heuresAffectation(a, personne(), ctx({ affectations: [a] }))).toBe(32);
  });

  it('F08-C6 affectation uniquement sur un week-end : 0 h', () => {
    const a = affectation({ dateDebut: SAM, dateFin: DIM, heuresParJour: 6 });
    expect(heuresAffectation(a, personne(), ctx({ affectations: [a] }))).toBe(0);
  });

  it('F08-C3 les jours fériés et les congés totaux sont exclus', () => {
    const a = affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 3 });
    const c = ctx({
      affectations: [a],
      joursFeries: [ferie(MER)],
      conges: [conge({ dateDebut: JEU, dateFin: JEU })],
    });
    expect(heuresAffectation(a, personne(), c)).toBe(9);
  });

  it('F08-C3 un congé en attente ne retire aucun jour', () => {
    const a = affectation({ dateDebut: LUN, dateFin: VEN, heuresParJour: 3 });
    const c = ctx({ affectations: [a], conges: [conge({ dateDebut: JEU, dateFin: JEU, statut: 'en_attente' })] });
    expect(heuresAffectation(a, personne(), c)).toBe(15);
  });

  it("F08-C3 les autres affectations du même jour n'influencent pas le total de celle-ci", () => {
    const a = affectation({ dateDebut: LUN, dateFin: MAR, heuresParJour: 3 });
    const b = affectation({ dateDebut: LUN, dateFin: MAR, heuresParJour: 5 });
    expect(heuresAffectation(a, personne(), ctx({ affectations: [a, b] }))).toBe(6);
  });

  it("F08-C6 une affectation d'un seul jour ouvré", () => {
    const a = affectation({ dateDebut: MAR, dateFin: MAR, heuresParJour: 2.5 });
    expect(heuresAffectation(a, personne(), ctx({ affectations: [a] }))).toBe(2.5);
  });
});
