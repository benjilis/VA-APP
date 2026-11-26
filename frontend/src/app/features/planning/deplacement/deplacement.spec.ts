import { describe, expect, it } from 'vitest';
import { Personne } from '../../../core/domain/personne.model';
import { Affectation } from '../../../core/domain/planning.model';
import { decalerAffectation, decalerSelection, deplacementAutorise, joursDecalageValide, redimensionner } from './deplacement';

function affectation(over: Partial<Affectation> = {}): Affectation {
  return {
    id: 'a1', personneId: 'p1', projetId: 'proj1', phaseId: null, tacheId: null, libelle: null,
    dateDebut: '2026-11-23', dateFin: '2026-11-27', heuresParJour: 4, statut: 'confirmee', note: '', ...over,
  };
}
function personne(over: Partial<Personne> = {}): Personne {
  return {
    id: 'p2', nom: 'Bob', email: 'bob@example.test', profilId: 'pr1', competenceIds: [], equipeId: null, lieuId: null,
    heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false, ...over,
  };
}

describe('decalerAffectation (F11-C2)', () => {
  it('F11-C2 décale début et fin de N jours calendaires, durée et h/j conservées', () => {
    const r = decalerAffectation(affectation(), 3);
    expect(r.dateDebut).toBe('2026-11-26');
    expect(r.dateFin).toBe('2026-11-30');
    expect(r.heuresParJour).toBe(4);
    expect(r.id).toBe('a1');
    expect(r.projetId).toBe('proj1');
  });

  it('F11-C2 N négatif : décale vers le passé, y compris à travers un changement de mois', () => {
    const r = decalerAffectation(affectation({ dateDebut: '2026-12-02', dateFin: '2026-12-04' }), -3);
    expect(r.dateDebut).toBe('2026-11-29');
    expect(r.dateFin).toBe('2026-12-01');
  });

  it('F11-C2 N = 0 : mêmes dates (limite)', () => {
    const r = decalerAffectation(affectation(), 0);
    expect(r.dateDebut).toBe('2026-11-23');
    expect(r.dateFin).toBe('2026-11-27');
  });

  it('F11-C2 conserve la durée à travers un changement d\'heure (fin octobre)', () => {
    const r = decalerAffectation(affectation({ dateDebut: '2027-10-20', dateFin: '2027-10-31' }), 7);
    expect(r.dateDebut).toBe('2027-10-27');
    expect(r.dateFin).toBe('2027-11-07');
  });

  it('F11-C2 la personne est changée quand elle est fournie, conservée sinon', () => {
    expect(decalerAffectation(affectation(), 1, 'p9').personneId).toBe('p9');
    expect(decalerAffectation(affectation(), 1).personneId).toBe('p1');
  });

  it('F11-C2 ne modifie pas l\'objet d\'origine', () => {
    const origine = affectation();
    const copie = { ...origine };
    const r = decalerAffectation(origine, 5, 'p9');
    expect(origine).toEqual(copie);
    expect(r).not.toBe(origine);
  });
});

describe('decalerSelection (F11-C3)', () => {
  const a1 = affectation({ id: 'a1' });
  const a2 = affectation({ id: 'a2', dateDebut: '2026-12-01', dateFin: '2026-12-02' });
  const a3 = affectation({ id: 'a3', dateDebut: '2026-12-10', dateFin: '2026-12-10' });

  it('F11-C3 décale toutes les affectations sélectionnées et seulement celles-ci', () => {
    const r = decalerSelection([a1, a2, a3], ['a1', 'a2'], 7);
    expect(r.map((a) => a.id).sort()).toEqual(['a1', 'a2']);
    expect(r.find((a) => a.id === 'a1')!.dateDebut).toBe('2026-11-30');
    expect(r.find((a) => a.id === 'a2')!.dateFin).toBe('2026-12-09');
  });

  it('F11-C3 nombre de jours négatif accepté', () => {
    const r = decalerSelection([a1, a2, a3], ['a3'], -10);
    expect(r).toHaveLength(1);
    expect(r[0].dateDebut).toBe('2026-11-30');
  });

  it('F11-C3 sélection vide ou ids inconnus : aucun résultat, entrées non mutées', () => {
    expect(decalerSelection([a1, a2], [], 3)).toEqual([]);
    expect(decalerSelection([a1, a2], ['zzz'], 3)).toEqual([]);
    expect(a1.dateDebut).toBe('2026-11-23');
  });
});

describe('joursDecalageValide (F11-C3)', () => {
  it('F11-C3 accepte les entiers de -365 à 365 (bornes incluses)', () => {
    for (const n of [-365, -1, 0, 1, 30, 365]) expect(joursDecalageValide(n), String(n)).toBe(true);
  });

  it('F11-C3 refuse hors bornes', () => {
    for (const n of [-366, 366, 1000]) expect(joursDecalageValide(n), String(n)).toBe(false);
  });

  it('F11-C3 refuse les non-entiers et valeurs non finies', () => {
    for (const n of [1.5, NaN, Infinity, -Infinity]) expect(joursDecalageValide(n), String(n)).toBe(false);
  });
});

describe('redimensionner (F11-C4, logique)', () => {
  it('F11-C4 allonge la date de fin, le reste est conservé', () => {
    const r = redimensionner(affectation(), '2026-12-04')!;
    expect(r.dateDebut).toBe('2026-11-23');
    expect(r.dateFin).toBe('2026-12-04');
    expect(r.heuresParJour).toBe(4);
  });

  it('F11-C4 raccourcit la date de fin', () => {
    expect(redimensionner(affectation(), '2026-11-24')!.dateFin).toBe('2026-11-24');
  });

  it('F11-C4 fin = début autorisée (limite : un seul jour)', () => {
    expect(redimensionner(affectation(), '2026-11-23')!.dateFin).toBe('2026-11-23');
  });

  it('F11-C4 refuse (null) une fin antérieure au début', () => {
    expect(redimensionner(affectation(), '2026-11-22')).toBeNull();
  });

  it('F11-C4 ne modifie pas l\'objet d\'origine', () => {
    const origine = affectation();
    redimensionner(origine, '2026-12-04');
    expect(origine.dateFin).toBe('2026-11-27');
  });
});

describe('deplacementAutorise (F11, cas limites)', () => {
  it('F11 autorise une personne active', () => {
    expect(deplacementAutorise(personne())).toBe(true);
  });

  it('F11 refuse une personne archivée', () => {
    expect(deplacementAutorise(personne({ archive: true }))).toBe(false);
  });

  it('F11 refuse une personne absente (hors de la grille)', () => {
    expect(deplacementAutorise(undefined)).toBe(false);
    expect(deplacementAutorise(null)).toBe(false);
  });
});
