import { Affectation } from '../../../core/domain/planning.model';
import { joursEntre } from '../../../core/utils/dates';
import { VUE_SEMAINE_JOURS } from '../../../core/domain/constantes';
import { decalerReference, joursDeLaPeriode, libellePeriode, placerAffectations, segmentVisible } from './grille.logique';

function aff(id: string, dateDebut: string, dateFin: string, over: Partial<Affectation> = {}): Affectation {
  return {
    id, personneId: 'pers', projetId: 'proj', phaseId: null, tacheId: null, libelle: null,
    dateDebut, dateFin, heuresParJour: 2, statut: 'confirmee', note: '', ...over,
  };
}

const SEMAINE = joursEntre('2026-11-23', '2026-11-29');

describe('grille.logique : joursDeLaPeriode', () => {
  it('F07-C1 vue semaine : 7 jours du lundi au dimanche contenant la référence (jeudi 26/11/2026)', () => {
    const jours = joursDeLaPeriode('semaine', '2026-11-26');
    expect(jours).toHaveLength(VUE_SEMAINE_JOURS);
    expect(jours[0]).toBe('2026-11-23');
    expect(jours[6]).toBe('2026-11-29');
  });

  it('F07-C1 vue semaine : un dimanche appartient à la semaine qui finit ce jour-là', () => {
    expect(joursDeLaPeriode('semaine', '2026-11-29')[0]).toBe('2026-11-23');
  });

  it('F07-C1 vue mois : autant de jours que le mois (30 en novembre 2026), du 1er au dernier', () => {
    const jours = joursDeLaPeriode('mois', '2026-11-26');
    expect(jours).toHaveLength(30);
    expect(jours[0]).toBe('2026-11-01');
    expect(jours[29]).toBe('2026-11-30');
  });

  it('F07-C1 vue mois : 31 jours en décembre, 29 en février bissextile 2028, 28 en février 2027', () => {
    expect(joursDeLaPeriode('mois', '2026-12-15')).toHaveLength(31);
    expect(joursDeLaPeriode('mois', '2028-02-10')).toHaveLength(29);
    expect(joursDeLaPeriode('mois', '2027-02-10')).toHaveLength(28);
  });
});

describe('grille.logique : decalerReference', () => {
  it('F07-C2 semaine : Suivant = +7 jours, Précédent = -7 jours', () => {
    expect(decalerReference('semaine', '2026-11-26', 1)).toBe('2026-12-03');
    expect(decalerReference('semaine', '2026-11-26', -1)).toBe('2026-11-19');
  });

  it("F07-C2 mois : Suivant/Précédent donnent le 1er du mois voisin, y compris au changement d'année", () => {
    expect(decalerReference('mois', '2026-11-26', 1)).toBe('2026-12-01');
    expect(decalerReference('mois', '2026-11-26', -1)).toBe('2026-10-01');
    expect(decalerReference('mois', '2026-12-31', 1)).toBe('2027-01-01');
    expect(decalerReference('mois', '2026-01-15', -1)).toBe('2025-12-01');
  });
});

describe('grille.logique : libellePeriode', () => {
  it('F07-C2 même mois : « 23 – 29 nov. 2026 »', () => {
    expect(libellePeriode(SEMAINE)).toBe('23 – 29 nov. 2026');
  });

  it('F07-C2 mois entier : « 1 – 30 nov. 2026 »', () => {
    expect(libellePeriode(joursDeLaPeriode('mois', '2026-11-10'))).toBe('1 – 30 nov. 2026');
  });

  it('F07-C2 deux mois : « 30 nov. – 6 déc. 2026 »', () => {
    expect(libellePeriode(joursDeLaPeriode('semaine', '2026-12-02'))).toBe('30 nov. – 6 déc. 2026');
  });

  it('F07-C2 deux années : « 28 déc. 2026 – 3 janv. 2027 »', () => {
    expect(libellePeriode(joursDeLaPeriode('semaine', '2026-12-30'))).toBe('28 déc. 2026 – 3 janv. 2027');
  });
});

describe('grille.logique : segmentVisible', () => {
  it('F07-C3 affectation entièrement dans la période : index de début et de fin, pas de troncature', () => {
    expect(segmentVisible(aff('a', '2026-11-24', '2026-11-26'), SEMAINE)).toEqual({
      debutIndex: 1, finIndex: 3, tronqueAvant: false, tronqueApres: false,
    });
  });

  it('F07 cas limite : commence avant la période, tronquée au bord gauche avec indicateur de continuité', () => {
    expect(segmentVisible(aff('a', '2026-11-16', '2026-11-25'), SEMAINE)).toEqual({
      debutIndex: 0, finIndex: 2, tronqueAvant: true, tronqueApres: false,
    });
  });

  it('F07 cas limite : finit après la période, tronquée au bord droit', () => {
    expect(segmentVisible(aff('a', '2026-11-27', '2026-12-10'), SEMAINE)).toEqual({
      debutIndex: 4, finIndex: 6, tronqueAvant: false, tronqueApres: true,
    });
  });

  it('F07 cas limite : déborde des deux côtés', () => {
    expect(segmentVisible(aff('a', '2026-11-01', '2026-12-31'), SEMAINE)).toEqual({
      debutIndex: 0, finIndex: 6, tronqueAvant: true, tronqueApres: true,
    });
  });

  it("F07 cas limite : affectation d'un seul jour, aux bornes de la période", () => {
    expect(segmentVisible(aff('a', '2026-11-23', '2026-11-23'), SEMAINE)).toEqual({
      debutIndex: 0, finIndex: 0, tronqueAvant: false, tronqueApres: false,
    });
    expect(segmentVisible(aff('b', '2026-11-29', '2026-11-29'), SEMAINE)).toEqual({
      debutIndex: 6, finIndex: 6, tronqueAvant: false, tronqueApres: false,
    });
  });

  it('F07 erreur : affectation entièrement hors période (avant ou après) → null', () => {
    expect(segmentVisible(aff('a', '2026-11-01', '2026-11-22'), SEMAINE)).toBeNull();
    expect(segmentVisible(aff('b', '2026-11-30', '2026-12-04'), SEMAINE)).toBeNull();
  });
});

describe('grille.logique : placerAffectations', () => {
  it('F07-C3 aucune affectation → aucune piste', () => {
    expect(placerAffectations([], SEMAINE)).toEqual([]);
  });

  it('F07-C3 affectations successives sans recouvrement : une seule piste', () => {
    const pistes = placerAffectations([aff('a', '2026-11-23', '2026-11-24'), aff('b', '2026-11-25', '2026-11-27')], SEMAINE);
    expect(pistes).toHaveLength(1);
    expect(pistes[0].map((a) => a.id)).toEqual(['a', 'b']);
  });

  it('F07-C3 deux affectations le même jour sont empilées sur deux pistes différentes', () => {
    const pistes = placerAffectations([aff('a', '2026-11-23', '2026-11-25'), aff('b', '2026-11-25', '2026-11-27')], SEMAINE);
    expect(pistes).toHaveLength(2);
    expect(pistes[0].map((a) => a.id)).toEqual(['a']);
    expect(pistes[1].map((a) => a.id)).toEqual(['b']);
  });

  it('F07-C3 aucune piste ne contient deux affectations qui se recouvrent, chaque affectation visible est placée une fois, nombre de pistes minimal', () => {
    const toutes = [
      aff('a', '2026-11-23', '2026-11-29'), aff('b', '2026-11-23', '2026-11-24'), aff('c', '2026-11-24', '2026-11-26'),
      aff('d', '2026-11-25', '2026-11-25'), aff('e', '2026-11-26', '2026-11-28'), aff('f', '2026-11-28', '2026-11-29'),
    ];
    const pistes = placerAffectations(toutes, SEMAINE);
    for (const piste of pistes) {
      const tri = [...piste].sort((x, y) => x.dateDebut.localeCompare(y.dateDebut));
      for (let i = 1; i < tri.length; i++) expect(tri[i].dateDebut > tri[i - 1].dateFin).toBe(true);
    }
    expect(pistes.flat().map((a) => a.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    // le jour le plus chargé (le 25 : a, c, d) en compte 3
    expect(pistes).toHaveLength(3);
  });

  it('F07-C3 les affectations hors de la période visible ne sont pas placées', () => {
    const pistes = placerAffectations([aff('a', '2026-10-01', '2026-10-05'), aff('b', '2026-11-24', '2026-11-24')], SEMAINE);
    expect(pistes.flat().map((a) => a.id)).toEqual(['b']);
  });

  it("F07-C3 placement déterministe : même résultat quel que soit l'ordre d'entrée", () => {
    const a = aff('a', '2026-11-23', '2026-11-25');
    const b = aff('b', '2026-11-24', '2026-11-26');
    const c = aff('c', '2026-11-26', '2026-11-27');
    const ids = (p: Affectation[][]) => p.map((piste) => piste.map((x) => x.id));
    expect(ids(placerAffectations([c, b, a], SEMAINE))).toEqual(ids(placerAffectations([a, b, c], SEMAINE)));
  });
});
