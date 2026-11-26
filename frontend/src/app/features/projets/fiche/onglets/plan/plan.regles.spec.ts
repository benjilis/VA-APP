import { Affectation } from '../../../../../core/domain/planning.model';
import { Jalon, Projet, Tache } from '../../../../../core/domain/projet.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { joursEntre } from '../../../../../core/utils/dates';
import {
  elementsUtilisantPhase,
  jalonEnRetard,
  libelleBudgetRestant,
  personnesDuPlan,
  phaseHorsProjet,
} from './plan.regles';

// API imposée (plan.regles.ts, fonctions pures) :
//  jalonEnRetard(jalon: Jalon, aujourdhui: IsoDate): boolean                       statut 'a_venir' ET date < aujourdhui (strict)
//  phaseHorsProjet(phase: {dateDebut,dateFin}, projet: {dateDebut,dateFin}): boolean  début < début projet OU fin > fin projet
//  elementsUtilisantPhase(phaseId, affectations, taches): { affectationIds: Id[]; tacheIds: Id[]; total: number }
//  personnesDuPlan(projet, personnes, affectations, jours): Personne[]
//     personnes (ordre d'entrée conservé) ayant ≥ 1 affectation du projet qui chevauche `jours` ;
//     si le projet n'a AUCUNE affectation (toutes périodes) : [chef de projet] s'il existe dans `personnes`, sinon [].
//  libelleBudgetRestant(pourcentage: number | null): string | null
//     null -> null ; p <= 100 -> « Budget : <100 - p> % restant » ; p > 100 -> « Budget dépassé de <p - 100> % »

const norm = (s: string | null): string | null => (s === null ? null : s.replace(/\s+/g, ' ').trim());

const jalon = (over: Partial<Jalon>): Jalon => ({ id: 'j', projetId: 'p', nom: 'Jalon', date: '2026-11-20', statut: 'a_venir', ...over });

describe('plan.regles', () => {
  describe('jalonEnRetard (F13-C3)', () => {
    it('F13-C3 un jalon « à venir » dont la date est passée est en retard', () => {
      expect(jalonEnRetard(jalon({ date: '2026-11-25' }), '2026-11-26')).toBe(true);
    });
    it("F13-C3 limite : un jalon à venir daté d'aujourd'hui ou du futur n'est pas en retard", () => {
      expect(jalonEnRetard(jalon({ date: '2026-11-26' }), '2026-11-26')).toBe(false);
      expect(jalonEnRetard(jalon({ date: '2026-11-27' }), '2026-11-26')).toBe(false);
    });
    it("F13-C3 un jalon atteint ou manqué n'est jamais en retard, même daté du passé", () => {
      expect(jalonEnRetard(jalon({ statut: 'atteint' }), '2026-11-26')).toBe(false);
      expect(jalonEnRetard(jalon({ statut: 'manque' }), '2026-11-26')).toBe(false);
    });
  });

  describe('phaseHorsProjet (F13-C2)', () => {
    const projet = { dateDebut: '2026-11-02', dateFin: '2026-12-18' };
    it("F13-C2 une phase entièrement dans le projet n'en sort pas (bornes incluses)", () => {
      expect(phaseHorsProjet({ dateDebut: '2026-11-02', dateFin: '2026-12-18' }, projet)).toBe(false);
      expect(phaseHorsProjet({ dateDebut: '2026-11-10', dateFin: '2026-11-20' }, projet)).toBe(false);
    });
    it('F13-C2 une phase qui commence avant ou finit après le projet en sort', () => {
      expect(phaseHorsProjet({ dateDebut: '2026-11-01', dateFin: '2026-11-20' }, projet)).toBe(true);
      expect(phaseHorsProjet({ dateDebut: '2026-11-10', dateFin: '2026-12-19' }, projet)).toBe(true);
    });
  });

  describe('elementsUtilisantPhase (F13-C4)', () => {
    const aff = (id: string, phaseId: string | null): Affectation => ({
      id, personneId: 'x', projetId: 'p', phaseId, tacheId: null, libelle: null, dateDebut: '2026-11-23', dateFin: '2026-11-23',
      heuresParJour: 4, statut: 'confirmee', note: '',
    });
    const tache = (id: string, phaseId: string | null): Tache => ({
      id, projetId: 'p', phaseId, nom: id, personneId: null, dateDebut: '2026-11-23', dateFin: '2026-11-24', heuresEstimees: 5,
      statut: 'a_faire', predecesseurIds: [],
    });
    it('F13-C4 compte les affectations et les tâches rattachées à la phase, et seulement celles-là', () => {
      const r = elementsUtilisantPhase('ph1', [aff('a1', 'ph1'), aff('a2', 'ph2'), aff('a3', null)], [tache('t1', 'ph1'), tache('t2', 'ph1'), tache('t3', 'ph2')]);
      expect(r.affectationIds).toEqual(['a1']);
      expect([...r.tacheIds].sort()).toEqual(['t1', 't2']);
      expect(r.total).toBe(3);
    });
    it('F13-C4 limite : phase inutilisée → total 0', () => {
      expect(elementsUtilisantPhase('ph9', [aff('a1', 'ph1')], [tache('t1', null)])).toEqual({ affectationIds: [], tacheIds: [], total: 0 });
    });
  });

  describe('personnesDuPlan (F15-C1)', () => {
    const projet = { id: 'p', chefDeProjetId: 'c' } as Projet;
    const pers = (id: string): Personne => ({ id, nom: id }) as Personne;
    const personnes = [pers('a'), pers('b'), pers('c')];
    const aff = (id: string, personneId: string, projetId: string, debut: string, fin: string): Affectation => ({
      id, personneId, projetId, phaseId: null, tacheId: null, libelle: null, dateDebut: debut, dateFin: fin,
      heuresParJour: 4, statut: 'confirmee', note: '',
    });
    const semaine = joursEntre('2026-11-23', '2026-11-29');

    it('F15-C1 ne garde que les personnes ayant une affectation de CE projet qui chevauche la période, sans doublon', () => {
      const affs = [
        aff('1', 'a', 'p', '2026-11-20', '2026-11-23'),
        aff('2', 'a', 'p', '2026-11-25', '2026-11-26'),
        aff('3', 'b', 'autre', '2026-11-23', '2026-11-27'),
      ];
      expect(personnesDuPlan(projet, personnes, affs, semaine).map((x) => x.id)).toEqual(['a']);
    });
    it('F15-C1 limite : affectation finie la veille de la période → exclue, et pas de chef suggéré (le projet a des affectations)', () => {
      const affs = [aff('1', 'a', 'p', '2026-11-16', '2026-11-22')];
      expect(personnesDuPlan(projet, personnes, affs, semaine)).toEqual([]);
    });
    it('F15-C1 cas limite : projet sans aucune affectation → le chef de projet', () => {
      expect(personnesDuPlan(projet, personnes, [aff('3', 'b', 'autre', '2026-11-23', '2026-11-23')], semaine).map((x) => x.id)).toEqual(['c']);
    });
    it('F15-C1 cas limite : projet sans affectation et sans chef de projet → liste vide', () => {
      expect(personnesDuPlan({ ...projet, chefDeProjetId: null }, personnes, [], semaine)).toEqual([]);
    });
  });

  describe('libelleBudgetRestant (F15-C2)', () => {
    it('F15-C2 sous 100 % : « Budget : X % restant » avec X = 100 - pourcentage', () => {
      expect(norm(libelleBudgetRestant(20))).toBe('Budget : 80 % restant');
      expect(norm(libelleBudgetRestant(0))).toBe('Budget : 100 % restant');
    });
    it('F15-C2 limite : exactement 100 % → « Budget : 0 % restant » (jamais négatif)', () => {
      expect(norm(libelleBudgetRestant(100))).toBe('Budget : 0 % restant');
    });
    it('F15-C2 au-delà de 100 % : « Budget dépassé de X % »', () => {
      expect(norm(libelleBudgetRestant(130))).toBe('Budget dépassé de 30 %');
      expect(norm(libelleBudgetRestant(101))).toBe('Budget dépassé de 1 %');
    });
    it('F15-C2 pas de budget (null) → null', () => {
      expect(libelleBudgetRestant(null)).toBeNull();
    });
  });
});
