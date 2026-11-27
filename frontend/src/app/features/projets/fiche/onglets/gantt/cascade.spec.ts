import { describe, expect, it } from 'vitest';
import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { Tache } from '../../../../../core/domain/projet.model';
import { messageCascade, planCascade } from './cascade';

// Semaine de référence : lun 2026-11-23, mar 24, mer 25, jeu 26, ven 27, sam 28, dim 29, lun 30.

function tache(id: Id, dateDebut: IsoDate, dateFin: IsoDate, predecesseurIds: Id[] = []): Tache {
  return {
    id,
    projetId: 'p1',
    phaseId: null,
    nom: `Tâche ${id}`,
    personneId: null,
    dateDebut,
    dateFin,
    heuresEstimees: 8,
    statut: 'a_faire',
    predecesseurIds,
  };
}

function parId(res: Tache[]): Record<Id, Tache> {
  return Object.fromEntries(res.map((t) => [t.id, t]));
}

function ids(res: Tache[]): Id[] {
  return res.map((t) => t.id).sort();
}

describe('messageCascade', () => {
  it('F27-C1 reprend le texte du CDC avec N remplacé', () => {
    expect(messageCascade(3)).toBe('Décaler 3 tâche(s) dépendante(s) pour respecter les dépendances ?');
    expect(messageCascade(1)).toBe('Décaler 1 tâche(s) dépendante(s) pour respecter les dépendances ?');
  });
});

describe('planCascade', () => {
  // A passe de lun.–mer. (fin 25) à lun.–ven. (fin 27) : ses successeurs doivent commencer le 28 au plus tôt.
  const avantA = tache('A', '2026-11-23', '2026-11-25');
  const apresA = tache('A', '2026-11-23', '2026-11-27');

  it('F27-C1 un successeur qui commencerait avant le lendemain de la nouvelle fin est à décaler', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const res = planCascade(apresA, avantA, [apresA, b]);
    expect(ids(res)).toEqual(['B']);
  });

  it('F27-C2 le successeur commence le jour calendaire suivant la fin du prédécesseur, durée calendaire conservée', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const [b2] = planCascade(apresA, avantA, [apresA, b]);
    expect(b2.dateDebut).toBe('2026-11-28');
    expect(b2.dateFin).toBe('2026-11-29');
    expect(b2.nom).toBe(b.nom);
    expect(b2.predecesseurIds).toEqual(['A']);
  });

  it('F27-C2 la durée en jours calendaires est conservée même sur plusieurs jours', () => {
    const b = tache('B', '2026-11-24', '2026-11-30', ['A']); // 7 jours
    const [b2] = planCascade(apresA, avantA, [apresA, b]);
    expect(b2.dateDebut).toBe('2026-11-28');
    expect(b2.dateFin).toBe('2026-12-04');
  });

  it('F27-C1 aucun successeur en conflit : liste vide', () => {
    const b = tache('B', '2026-11-30', '2026-12-01', ['A']);
    expect(planCascade(apresA, avantA, [apresA, b])).toEqual([]);
  });

  it('F27-C1 un successeur qui commence exactement le lendemain de la nouvelle fin n’est pas en conflit', () => {
    const b = tache('B', '2026-11-28', '2026-11-28', ['A']);
    expect(planCascade(apresA, avantA, [apresA, b])).toEqual([]);
  });

  it('F27-C1 un successeur qui commence le jour même de la nouvelle fin est en conflit', () => {
    const b = tache('B', '2026-11-27', '2026-11-27', ['A']);
    const res = planCascade(apresA, avantA, [apresA, b]);
    expect(res).toHaveLength(1);
    expect(res[0].dateDebut).toBe('2026-11-28');
    expect(res[0].dateFin).toBe('2026-11-28');
  });

  it('F27-C1 aucun successeur du tout : liste vide', () => {
    const autre = tache('X', '2026-11-23', '2026-11-30');
    expect(planCascade(apresA, avantA, [apresA, autre])).toEqual([]);
  });

  it('F27-C1 les tâches non liées à la tâche modifiée ne sont jamais déplacées', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const x = tache('X', '2026-11-26', '2026-11-27');
    const res = planCascade(apresA, avantA, [apresA, b, x]);
    expect(ids(res)).toEqual(['B']);
  });

  it('F27-C1 fonctionne que la liste contienne la tâche modifiée ou son ancienne version', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const res = planCascade(apresA, avantA, [avantA, b]);
    expect(ids(res)).toEqual(['B']);
    expect(res[0].dateDebut).toBe('2026-11-28');
  });

  it('F27-C2 la règle s’applique récursivement aux successeurs des successeurs', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const c = tache('C', '2026-11-28', '2026-11-30', ['B']);
    const res = parId(planCascade(apresA, avantA, [apresA, b, c]));
    expect(Object.keys(res).sort()).toEqual(['B', 'C']);
    expect(res['B'].dateDebut).toBe('2026-11-28');
    expect(res['B'].dateFin).toBe('2026-11-29');
    // C commence le 28 alors que B finit le 29 : nouveau début 30/11, durée de 3 jours conservée.
    expect(res['C'].dateDebut).toBe('2026-11-30');
    expect(res['C'].dateFin).toBe('2026-12-02');
  });

  it('F27-C2 un successeur de successeur sans conflit après décalage n’est pas déplacé', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const c = tache('C', '2026-12-10', '2026-12-11', ['B']);
    const res = planCascade(apresA, avantA, [apresA, b, c]);
    expect(ids(res)).toEqual(['B']);
  });

  it('F27-C2 un successeur à plusieurs prédécesseurs commence après le plus tardif (y compris non déplacé)', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const d = tache('D', '2026-11-24', '2026-12-02'); // non déplacée, finit le 2 décembre
    const c = tache('C', '2026-11-28', '2026-11-28', ['B', 'D']);
    const res = parId(planCascade(apresA, avantA, [apresA, b, c, d]));
    expect(Object.keys(res).sort()).toEqual(['B', 'C']);
    expect(res['C'].dateDebut).toBe('2026-12-03');
    expect(res['C'].dateFin).toBe('2026-12-03');
  });

  it('F27-C2 le prédécesseur le plus tardif est celui déplacé (dates après décalage)', () => {
    // D finit le 28 (non déplacée) ; B déplacée finit le 29 : C doit commencer le 30.
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const d = tache('D', '2026-11-24', '2026-11-28');
    const c = tache('C', '2026-11-29', '2026-11-29', ['B', 'D']);
    const res = parId(planCascade(apresA, avantA, [apresA, b, c, d]));
    expect(res['C'].dateDebut).toBe('2026-11-30');
  });

  it('F27-C2 chaque tâche n’est déplacée qu’une fois (losange A → B, C → D)', () => {
    const b = tache('B', '2026-11-26', '2026-11-26', ['A']);
    const c = tache('C', '2026-11-26', '2026-11-27', ['A']);
    const d = tache('D', '2026-11-27', '2026-11-27', ['B', 'C']);
    const res = planCascade(apresA, avantA, [apresA, b, c, d]);
    expect(res).toHaveLength(3);
    expect(ids(res)).toEqual(['B', 'C', 'D']);
    const m = parId(res);
    expect(m['B'].dateDebut).toBe('2026-11-28');
    expect(m['C'].dateDebut).toBe('2026-11-28');
    expect(m['C'].dateFin).toBe('2026-11-29');
    // D doit attendre la fin de C (29) et non celle de B (28).
    expect(m['D'].dateDebut).toBe('2026-11-30');
    expect(m['D'].dateFin).toBe('2026-11-30');
  });

  it('F27-C4 une fin avancée ne déplace jamais les successeurs', () => {
    const avance = tache('A', '2026-11-23', '2026-11-23');
    const b = tache('B', '2026-11-24', '2026-11-26', ['A']);
    expect(planCascade(avance, avantA, [avance, b])).toEqual([]);
  });

  it('F27-C4 une fin inchangée ne déplace rien, même si un conflit préexistait', () => {
    const b = tache('B', '2026-11-24', '2026-11-26', ['A']); // commence avant la fin de A
    expect(planCascade(avantA, avantA, [avantA, b])).toEqual([]);
  });

  it('F27-C4 changer seulement la date de début ne déplace rien', () => {
    const debutDecale = tache('A', '2026-11-24', '2026-11-25');
    const b = tache('B', '2026-11-24', '2026-11-26', ['A']);
    expect(planCascade(debutDecale, avantA, [debutDecale, b])).toEqual([]);
  });

  it('F27-C2 un cycle dans les données termine sans boucle infinie et sans doublon', () => {
    const a = tache('A', '2026-11-23', '2026-11-27', ['B']);
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const res = planCascade(a, avantA, [a, b]);
    expect(ids(res)).toContain('B');
    expect(new Set(res.map((t) => t.id)).size).toBe(res.length);
    expect(res.map((t) => t.id)).not.toContain('A');
  });

  it('F27-C2 un cycle ne contenant pas la tâche modifiée termine et ne déplace chaque tâche qu’une fois', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A', 'C']);
    const c = tache('C', '2026-11-28', '2026-11-29', ['B']);
    const res = planCascade(apresA, avantA, [apresA, b, c]);
    expect(new Set(res.map((t) => t.id)).size).toBe(res.length);
    expect(ids(res)).toContain('B');
  });

  it('F27-C2 un prédécesseur inconnu est ignoré sans erreur', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A', 'inconnu']);
    const res = planCascade(apresA, avantA, [apresA, b]);
    expect(ids(res)).toEqual(['B']);
    expect(res[0].dateDebut).toBe('2026-11-28');
  });

  it('F27-C2 les objets passés en entrée ne sont pas mutés', () => {
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const c = tache('C', '2026-11-28', '2026-11-30', ['B']);
    const liste = [apresA, b, c];
    const copie = structuredClone(liste);
    const copieAvant = structuredClone(avantA);
    const res = planCascade(apresA, avantA, liste);
    expect(liste).toEqual(copie);
    expect(avantA).toEqual(copieAvant);
    for (const r of res) {
      expect(liste).not.toContain(r);
    }
  });
});
