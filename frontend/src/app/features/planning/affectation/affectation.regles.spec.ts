import { describe, expect, it } from 'vitest';
import { ContexteCapacite } from '../../../core/capacity';
import { Personne } from '../../../core/domain/personne.model';
import { Affectation, Conge } from '../../../core/domain/planning.model';
import {
  BrouillonAffectation,
  datesValides,
  heuresValides,
  joursEnSurallocation,
  sortDesDatesDuProjet,
  statutParDefaut,
} from './affectation.regles';

// Semaine de référence : lundi 2031-03-03 au vendredi 2031-03-07, week-end 08 et 09, lundi suivant 10.
const LUN = '2031-03-03';
const MAR = '2031-03-04';
const MER = '2031-03-05';
const JEU = '2031-03-06';
const VEN = '2031-03-07';
const SAM = '2031-03-08';
const DIM = '2031-03-09';
const LUN2 = '2031-03-10';

const personne: Personne = {
  id: 'p-1', nom: 'Zoé Testeuse', email: 'zoe@contoso.test', profilId: 'pr-1', competenceIds: [],
  equipeId: null, lieuId: null, heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
};

function affectation(id: string, debut: string, fin: string, h: number, statut: Affectation['statut'] = 'confirmee'): Affectation {
  return {
    id, personneId: personne.id, projetId: 'proj-1', phaseId: null, tacheId: null, libelle: null,
    dateDebut: debut, dateFin: fin, heuresParJour: h, statut, note: '',
  };
}

function contexte(affectations: Affectation[], conges: Conge[] = []): ContexteCapacite {
  return {
    parametres: { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 },
    joursFeries: [],
    conges,
    affectations,
  };
}

function brouillon(debut: string, fin: string, h: number, extra: Partial<BrouillonAffectation> = {}): BrouillonAffectation {
  return { personneId: personne.id, dateDebut: debut, dateFin: fin, heuresParJour: h, statut: 'confirmee', ...extra };
}

describe('affectation.regles', () => {
  describe('heuresValides', () => {
    it('F09-C2 accepte les bornes 0,25 et 24 et les multiples de 0,25', () => {
      for (const h of [0.25, 0.5, 1, 7.75, 8, 24]) expect(heuresValides(h), String(h)).toBe(true);
    });

    it('F09-C6 refuse les valeurs hors bornes', () => {
      for (const h of [0, 0.2, -1, 24.25, 25, 100]) expect(heuresValides(h), String(h)).toBe(false);
    });

    it('F09-C2 refuse les valeurs qui ne sont pas un multiple de 0,25', () => {
      for (const h of [0.3, 1.1, 7.6, 23.9]) expect(heuresValides(h), String(h)).toBe(false);
    });

    it('F09-C2 refuse NaN et les infinis', () => {
      for (const h of [NaN, Infinity, -Infinity]) expect(heuresValides(h), String(h)).toBe(false);
    });
  });

  describe('datesValides', () => {
    it('F09-C6 accepte fin postérieure ou égale au début', () => {
      expect(datesValides(LUN, LUN)).toBe(true);
      expect(datesValides(LUN, VEN)).toBe(true);
    });

    it('F09-C6 refuse fin antérieure au début', () => {
      expect(datesValides(VEN, LUN)).toBe(false);
    });
  });

  describe('sortDesDatesDuProjet', () => {
    const projet = { dateDebut: '2031-03-03', dateFin: '2031-03-28' };

    it('F09 cas limite : false quand la période est incluse (bornes comprises)', () => {
      expect(sortDesDatesDuProjet({ dateDebut: '2031-03-03', dateFin: '2031-03-28' }, projet)).toBe(false);
      expect(sortDesDatesDuProjet({ dateDebut: '2031-03-10', dateFin: '2031-03-12' }, projet)).toBe(false);
    });

    it('F09 cas limite : true quand le début précède le projet', () => {
      expect(sortDesDatesDuProjet({ dateDebut: '2031-03-02', dateFin: '2031-03-05' }, projet)).toBe(true);
    });

    it('F09 cas limite : true quand la fin dépasse le projet', () => {
      expect(sortDesDatesDuProjet({ dateDebut: '2031-03-25', dateFin: '2031-03-29' }, projet)).toBe(true);
    });
  });

  describe('statutParDefaut (F10 cas limite)', () => {
    it('F10 renvoie « provisoire » pour un projet provisoire', () => {
      expect(statutParDefaut({ statut: 'provisoire' })).toBe('provisoire');
    });

    it('F10 renvoie « confirmee » pour les autres statuts de projet', () => {
      for (const s of ['confirme', 'termine', 'archive'] as const) expect(statutParDefaut({ statut: s }), s).toBe('confirmee');
    });
  });

  describe('joursEnSurallocation', () => {
    const existante = affectation('a-1', LUN, VEN, 5);

    it('F09-C3 renvoie les jours où le confirmé total dépasse la capacité, triés', () => {
      const jours = joursEnSurallocation(brouillon(MAR, MER, 3), personne, contexte([existante]));
      expect(jours).toEqual([MAR, MER]);
    });

    it('F09-C3 ne renvoie rien quand le total égale exactement la capacité (pas de dépassement)', () => {
      expect(joursEnSurallocation(brouillon(LUN, VEN, 2), personne, contexte([existante]))).toEqual([]);
    });

    it('F09-C3 ne renvoie que les jours de la période du brouillon', () => {
      const autre = affectation('a-2', LUN, VEN, 8); // déjà en surallocation toute la semaine
      expect(joursEnSurallocation(brouillon(MAR, MAR, 1), personne, contexte([autre]))).toEqual([MAR]);
    });

    it('F09-C3 en modification, l’affectation elle-même (même id) n’est pas comptée deux fois', () => {
      const modifiee = brouillon(LUN, VEN, 7, { id: 'a-1' });
      expect(joursEnSurallocation(modifiee, personne, contexte([existante]))).toEqual([]);
      const trop = brouillon(LUN, VEN, 8, { id: 'a-1' });
      expect(joursEnSurallocation(trop, personne, contexte([existante]))).toEqual([LUN, MAR, MER, JEU, VEN]);
    });

    it('F09-C3 / F08-C5 les affectations provisoires existantes ne comptent pas', () => {
      const provisoire = affectation('a-3', LUN, VEN, 6, 'provisoire');
      expect(joursEnSurallocation(brouillon(LUN, VEN, 2), personne, contexte([provisoire]))).toEqual([]);
    });

    it('F09-C3 / F08-C5 un brouillon provisoire ne met jamais en surallocation', () => {
      const provisoire = brouillon(LUN, VEN, 5, { statut: 'provisoire' });
      expect(joursEnSurallocation(provisoire, personne, contexte([existante]))).toEqual([]);
    });

    it('F09-C3 ignore les affectations des autres personnes', () => {
      const autrePersonne = { ...existante, id: 'a-4', personneId: 'p-2' };
      expect(joursEnSurallocation(brouillon(LUN, VEN, 7), personne, contexte([autrePersonne]))).toEqual([]);
    });

    it('F09-C3 les jours non travaillés (week-end) ne comptent pas', () => {
      expect(joursEnSurallocation(brouillon(SAM, DIM, 24), personne, contexte([]))).toEqual([]);
    });

    it('F09-C3 / F08-C1 un congé partiel approuvé réduit la capacité du jour', () => {
      const conge: Conge = {
        id: 'c-1', personneId: personne.id, type: 'conges_payes', dateDebut: LUN, dateFin: LUN,
        heuresParJour: 4, statut: 'approuve', note: '', motifRefus: null,
      };
      expect(joursEnSurallocation(brouillon(LUN, MAR, 4), personne, contexte([], [conge]))).toEqual([LUN]);
    });

    it('F09-C3 un brouillon seul peut dépasser la capacité (8 h pour 7 h)', () => {
      expect(joursEnSurallocation(brouillon(LUN2, LUN2, 8), personne, contexte([]))).toEqual([LUN2]);
    });
  });
});
