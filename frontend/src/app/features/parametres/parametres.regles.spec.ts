import { Personne } from '../../core/domain/personne.model';
import { JourFerie } from '../../core/domain/referentiel.model';
import {
  ferieEnDouble, heuresParJourDefautValides, joursOuvresValides, nbPersonnesDuLieu, tauxUtilisationValide,
} from './parametres.regles';

const ferie = (id: string, lieuId: string, date: string): JourFerie => ({ id, lieuId, date, libelle: 'X' });
const personne = (id: string, lieuId: string | null): Personne => ({
  id, nom: id, email: `${id}@x.test`, profilId: 'p', competenceIds: [], equipeId: null, lieuId,
  heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
});

describe('parametres.regles', () => {
  describe('joursOuvresValides', () => {
    it('F06-C1 au moins un jour compris entre 1 et 7 : valide', () => {
      expect(joursOuvresValides([1, 2, 3, 4, 5])).toBe(true);
      expect(joursOuvresValides([7])).toBe(true);
    });
    it('F06-C1 erreur : aucun jour ouvré est invalide', () => {
      expect(joursOuvresValides([])).toBe(false);
    });
    it('F06-C1 erreur : numéro de jour hors 1..7 invalide', () => {
      expect(joursOuvresValides([0, 1])).toBe(false);
      expect(joursOuvresValides([8])).toBe(false);
    });
  });

  describe('tauxUtilisationValide', () => {
    it('F06-C1 bornes 1 et 100 incluses', () => {
      expect(tauxUtilisationValide(1)).toBe(true);
      expect(tauxUtilisationValide(80)).toBe(true);
      expect(tauxUtilisationValide(100)).toBe(true);
    });
    it('F06-C1 erreur : 0, 101, négatif, NaN invalides', () => {
      expect(tauxUtilisationValide(0)).toBe(false);
      expect(tauxUtilisationValide(101)).toBe(false);
      expect(tauxUtilisationValide(-5)).toBe(false);
      expect(tauxUtilisationValide(Number.NaN)).toBe(false);
    });
  });

  describe('heuresParJourDefautValides', () => {
    it('F06-C1 entre 0,5 et 24 inclus', () => {
      expect(heuresParJourDefautValides(0.5)).toBe(true);
      expect(heuresParJourDefautValides(7)).toBe(true);
      expect(heuresParJourDefautValides(24)).toBe(true);
    });
    it('F06-C1 erreur : < 0,5, > 24, NaN invalides', () => {
      expect(heuresParJourDefautValides(0.4)).toBe(false);
      expect(heuresParJourDefautValides(24.5)).toBe(false);
      expect(heuresParJourDefautValides(Number.NaN)).toBe(false);
    });
  });

  describe('ferieEnDouble', () => {
    const feries = [ferie('1', 'fr', '2026-12-25'), ferie('2', 'be', '2026-07-21')];
    it('F06-C4 même lieu et même date : en double', () => {
      expect(ferieEnDouble('2026-12-25', 'fr', feries)).toBe(true);
    });
    it('F06-C4 même date mais autre lieu : pas en double', () => {
      expect(ferieEnDouble('2026-12-25', 'be', feries)).toBe(false);
    });
    it('F06-C4 date libre : pas en double', () => {
      expect(ferieEnDouble('2026-12-26', 'fr', feries)).toBe(false);
    });
    it('F06-C4 limite : le jour férié modifié (idExclu) ne se compare pas à lui-même', () => {
      expect(ferieEnDouble('2026-12-25', 'fr', feries, '1')).toBe(false);
    });
  });

  describe('nbPersonnesDuLieu', () => {
    it('F06-C2 compte les personnes rattachées au lieu', () => {
      const ps = [personne('a', 'fr'), personne('b', 'fr'), personne('c', 'be'), personne('d', null)];
      expect(nbPersonnesDuLieu('fr', ps)).toBe(2);
      expect(nbPersonnesDuLieu('be', ps)).toBe(1);
    });
    it('F06-C2 limite : lieu sans personne → 0', () => {
      expect(nbPersonnesDuLieu('zz', [personne('a', 'fr')])).toBe(0);
      expect(nbPersonnesDuLieu('fr', [])).toBe(0);
    });
  });
});
