import { LONGUEUR_NOM_MAX, LONGUEUR_NOTE_MAX } from '../../core/domain/constantes';
import { Projet } from '../../core/domain/projet.model';
import {
  budgetValide, datesValides, descriptionValide, filtrerParStatut, nomProjetEnDouble, nomProjetValide,
} from './projet.regles';

function projet(id: string, nom: string, statut: Projet['statut'] = 'confirme'): Projet {
  return {
    id, nom, client: 'Client', couleur: '#0B7A75', chefDeProjetId: null, statut,
    dateDebut: '2026-03-02', dateFin: '2026-04-30', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  };
}

describe('projet.regles', () => {
  describe('nomProjetEnDouble', () => {
    const projets = [projet('1', 'Alpha'), projet('2', 'Ancien', 'archive'), projet('3', 'Bêta', 'provisoire')];

    it('F05-C3 détecte un nom déjà pris par un projet non archivé', () => {
      expect(nomProjetEnDouble('Alpha', projets)).toBe(true);
    });
    it('F05-C3 ignore la casse, les accents et les espaces autour', () => {
      expect(nomProjetEnDouble('  alpha ', projets)).toBe(true);
      expect(nomProjetEnDouble('BETA', projets)).toBe(true);
    });
    it('F05-C3 un nom libre n\'est pas en double', () => {
      expect(nomProjetEnDouble('Gamma', projets)).toBe(false);
    });
    it('F05-C3 limite : le nom d\'un projet archivé peut être réutilisé', () => {
      expect(nomProjetEnDouble('Ancien', projets)).toBe(false);
    });
    it('F05-C3 limite : le projet en cours de modification (idExclu) ne se compare pas à lui-même', () => {
      expect(nomProjetEnDouble('Alpha', projets, '1')).toBe(false);
      expect(nomProjetEnDouble('Bêta', projets, '1')).toBe(true);
    });
  });

  describe('nomProjetValide', () => {
    it('F05-C3 un nom non vide de longueur <= LONGUEUR_NOM_MAX est valide', () => {
      expect(nomProjetValide('Projet')).toBe(true);
      expect(nomProjetValide('a'.repeat(LONGUEUR_NOM_MAX))).toBe(true);
    });
    it('F05-C3 erreur : nom vide, blanc ou trop long est refusé', () => {
      expect(nomProjetValide('')).toBe(false);
      expect(nomProjetValide('   ')).toBe(false);
      expect(nomProjetValide('a'.repeat(LONGUEUR_NOM_MAX + 1))).toBe(false);
    });
  });

  describe('datesValides', () => {
    it('F05-C5 fin postérieure au début : valide', () => {
      expect(datesValides('2026-03-02', '2026-03-03')).toBe(true);
    });
    it('F05-C5 limite : fin égale au début : valide', () => {
      expect(datesValides('2026-03-02', '2026-03-02')).toBe(true);
    });
    it('F05-C5 erreur : fin antérieure au début : invalide', () => {
      expect(datesValides('2026-03-02', '2026-03-01')).toBe(false);
    });
  });

  describe('budgetValide / descriptionValide', () => {
    it('F05-C3 budget >= 0 valide (0 compris)', () => {
      expect(budgetValide(0)).toBe(true);
      expect(budgetValide(1500.5)).toBe(true);
    });
    it('F05-C3 erreur : budget négatif ou non numérique refusé', () => {
      expect(budgetValide(-1)).toBe(false);
      expect(budgetValide(Number.NaN)).toBe(false);
    });
    it('F05-C3 description <= LONGUEUR_NOTE_MAX valide, au-delà refusée', () => {
      expect(descriptionValide('')).toBe(true);
      expect(descriptionValide('a'.repeat(LONGUEUR_NOTE_MAX))).toBe(true);
      expect(descriptionValide('a'.repeat(LONGUEUR_NOTE_MAX + 1))).toBe(false);
    });
  });

  describe('filtrerParStatut', () => {
    const projets = [projet('1', 'A', 'provisoire'), projet('2', 'B', 'confirme'), projet('3', 'C', 'termine'), projet('4', 'D', 'archive')];
    it('F05-C2 sans statut (null) : tous les projets sauf les archivés', () => {
      expect(filtrerParStatut(projets, null).map((x: Projet) => x.id)).toEqual(['1', '2', '3']);
    });
    it('F05-C2 avec un statut : uniquement ce statut, y compris « archive »', () => {
      expect(filtrerParStatut(projets, 'confirme').map((x: Projet) => x.id)).toEqual(['2']);
      expect(filtrerParStatut(projets, 'archive').map((x: Projet) => x.id)).toEqual(['4']);
    });
    it('F05-C2 limite : liste vide', () => {
      expect(filtrerParStatut([], null)).toEqual([]);
    });
  });
});
